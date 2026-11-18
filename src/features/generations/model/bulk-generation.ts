import { Array, Option, Record, Result } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import { type Generation, isGenerationPending } from '@/features/generations/model/generation';
import { textOr } from '@/features/generations/model/text';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import { ValidationError } from '@/shared/model/domain-errors';
import { GenerationRef } from '@/shared/model/identity';
import type { BulkCounts, BulkRecord, BulkSummary } from '@/shared/model/types';

export const MAX_BULK_COUNT = 50;

const BULK_MEMBER_PREFIX = 'bgi_';

const BULK_RETRY_AFTER_SECONDS = 2;

const COUNTED_STATUSES: Record.ReadonlyRecord<string, keyof BulkCounts> = {
  Deleted: 'deleted',
  Queued: 'queued',
  Ready: 'ready',
  Submitting: 'unknown',
  Unknown: 'unknown',
};

type GenerationKind<Bulk extends boolean> = Bulk extends true ? BulkGeneration : Generation;

type BulkMembers = readonly (Generation | null)[];

const isGenerationKind = <Bulk extends boolean>(generation: BulkGeneration | Generation, bulk: Bulk): generation is GenerationKind<Bulk> => {
  return generation.isBulk === bulk;
};

const kindMismatchMessage = (bulk: boolean) => {
  if (bulk) {
    return 'This request ID belongs to an individual generation';
  }
  return 'Use the bulk tools for this generation group';
};

const countCategory = (status: string): keyof BulkCounts => {
  const counted = Record.get(COUNTED_STATUSES, status);
  if (Option.isSome(counted)) {
    return counted.value;
  }
  if (isGenerationPending(status)) {
    return 'active';
  }
  return 'failed';
};

const countStatuses = (items: readonly { status: string }[]): BulkCounts => {
  const counts = { active: 0, deleted: 0, failed: 0, queued: 0, ready: 0, unknown: 0 };
  for (const item of items) {
    counts[countCategory(item.status)] += 1;
  }
  return counts;
};

const bulkStatus = (counts: BulkCounts) => {
  if (counts.active > 0) {
    return 'Generating';
  }
  if (counts.queued > 0) {
    return 'Queued';
  }
  if (counts.unknown > 0) {
    return 'Needs attention';
  }
  if (counts.failed > 0 && counts.ready > 0) {
    return 'Partial';
  }
  if (counts.failed > 0) {
    return 'Failed';
  }
  if (counts.ready > 0) {
    return 'Ready';
  }
  return 'Empty';
};

export const requireBulkCount = (count: number): Result.Result<number, ValidationError> => {
  if (!Number.isInteger(count) || count < 1 || count > MAX_BULK_COUNT) {
    return Result.fail(new ValidationError(`Bulk count must be an integer from 1 to ${MAX_BULK_COUNT}`));
  }
  return Result.succeed(count);
};

export const requireGenerationKind = <Bulk extends boolean>(generation: BulkGeneration | Generation, bulk: Bulk): Result.Result<GenerationKind<Bulk>, ValidationError> => {
  if (!isGenerationKind(generation, bulk)) {
    return Result.fail(new ValidationError(kindMismatchMessage(bulk)));
  }
  return Result.succeed(generation);
};

export const requireMatchingBulkCount = (batch: BulkGeneration, count: number): Result.Result<void, ValidationError> => {
  if (batch.count !== count) {
    return Result.fail(new ValidationError('This bulk request ID already has a different count. Resume it with its original count; use a new request ID only for a new requested group.'));
  }
  return Result.void;
};

export const requireSubmissionScope = (ref: GenerationRef, bulk = false): Result.Result<void, ValidationError> => {
  if (ref.requestId.startsWith(BULK_MEMBER_PREFIX) && !bulk) {
    return Result.fail(new ValidationError('Bulk member IDs are reserved; resume submission through the original group'));
  }
  return Result.void;
};

/** Immutable membership and source snapshot for one explicitly requested group. */
export class BulkGeneration {
  readonly isBulk = true;

  get composition() {
    return new Composition(this.#record.snapshot ?? { id: this.#record.id });
  }

  get count() {
    return this.#record.members.length;
  }

  get deleted() {
    return this.#record.status === 'Deleted';
  }

  get members() {
    const draftId = this.#record.draft_id;
    return this.#record.members.map((id) => {
      return new GenerationRef(draftId, id);
    });
  }

  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }

  #record: BulkRecord;

  constructor(record: BulkRecord) {
    this.#record = immutableSnapshot(record);
  }

  static create(ref: GenerationRef, composition: Composition, count: number, ids: () => string, now: string) {
    return Result.gen(function* () {
      yield* requireBulkCount(count);
      const input = yield* composition.generationInput();
      const members: string[] = [];
      for (let index = 0; index < count; index++) {
        const member = yield* GenerationRef.make(ref.draftId, `${BULK_MEMBER_PREFIX}${ids()}`);
        members.push(member.requestId);
      }
      return new BulkGeneration({
        ...ref.toJSON(),
        created: now,
        id: ref.requestId,
        kind: 'bulk',
        members,
        snapshot: composition.toJSON(),
        status: 'Queued',
        submitted_prompt: input.prompt,
      });
    });
  }

  delete(now: string) {
    this.#record = immutableSnapshot({
      ...this.ref.toJSON(),
      deleted_at: now,
      id: this.ref.requestId,
      kind: 'bulk',
      members: this.#record.members,
      status: 'Deleted',
    });
  }

  detail(jobs: BulkMembers) {
    const summary = this.summary(jobs);
    return {
      ...summary,
      items: this.items(jobs),
      polling: {
        continue_polling: !this.deleted && summary.counts.active > 0,
        retry_after_seconds: BULK_RETRY_AFTER_SECONDS,
      },
      prompt_details: {
        source: 'submitted' as const,
        text: this.#record.submitted_prompt ?? '',
      },
      submission_remaining: !this.deleted && summary.counts.queued > 0,
    };
  }

  gallerySummary() {
    return this.summary();
  }

  items(jobs: BulkMembers) {
    return this.members.map((ref, index) => {
      const job = jobs[index]?.toJSON();
      return {
        ...ref.toJSON(),
        error: textOr(job?.error, textOr(job?.message, null)),
        index: index + 1,
        status: textOr(job?.status, 'Queued'),
      };
    });
  }

  observe(jobs: BulkMembers) {
    if (this.deleted) {
      return;
    }
    const { counts, cover_request_id: coverRequestId, status } = this.summary(jobs);
    this.#record = immutableSnapshot({
      ...this.#record,
      projection: { counts, cover_request_id: coverRequestId, status },
    });
  }

  summary(jobs?: BulkMembers): BulkSummary {
    if (jobs === undefined) {
      return { ...this.summary([]), ...this.#record.projection };
    }
    const items = this.items(jobs);
    const counts = countStatuses(items);
    const cover = Array.findFirst(items, (item) => {
      return item.status === 'Ready';
    });
    return {
      ...this.ref.toJSON(),
      count: this.count,
      counts,
      cover_request_id: textOr(Option.getOrUndefined(cover)?.request_id, null),
      created: textOr(this.#record.created, null),
      kind: 'bulk',
      prompt: this.#record.snapshot?.prompt ?? '',
      resolution: textOr(this.#record.snapshot?.resolution, '2k'),
      status: this.deleted ? 'Deleted' : bulkStatus(counts),
    };
  }

  toJSON() {
    return structuredClone(this.#record);
  }
}
