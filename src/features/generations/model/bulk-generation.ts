import { Array, Option, Record, Result } from 'effect';

import { Composition } from '@/features/drafts/model/composition';
import { type Generation, isGenerationPending } from '@/features/generations/model/generation';
import { textOr } from '@/features/generations/model/text';
import { immutableSnapshot } from '@/shared/lib/snapshot';
import { ValidationError } from '@/shared/model/domain-errors';
import { GenerationRef } from '@/shared/model/identity';
import type { BulkCounts, BulkRecord, BulkSummary } from '@/shared/model/types';

/**
 * Largest group a single request may ask for, bounding paid BFL submissions per request ID.
 */
export const MAX_BULK_COUNT = 50;

/**
 * Request ID prefix reserved for group members, so they can only be submitted through their group.
 */
const BULK_MEMBER_PREFIX = 'bgi_';

/**
 * Delay suggested to clients between group status polls.
 */
const BULK_RETRY_AFTER_SECONDS = 2;

/**
 * Member statuses that map directly to a summary count; every other status is either active or failed.
 */
const COUNTED_STATUSES: Record.ReadonlyRecord<string, keyof BulkCounts> = {
  Deleted: 'deleted',
  Queued: 'queued',
  Ready: 'ready',
  Submitting: 'unknown',
  Unknown: 'unknown',
};

/**
 * The record class matching the requested kind: groups for `true`, individual generations for `false`.
 */
type GenerationKind<Bulk extends boolean> = Bulk extends true ? BulkGeneration : Generation;

/**
 * Loaded member generations in group order, with `null` for members not submitted yet.
 */
type BulkMembers = readonly (Generation | null)[];

/**
 * Whether a record is the requested kind of generation.
 */
const isGenerationKind = <Bulk extends boolean>(generation: BulkGeneration | Generation, bulk: Bulk): generation is GenerationKind<Bulk> => {
  return generation.isBulk === bulk;
};

/**
 * Explains which tools to use when a request ID belongs to the other kind of generation.
 */
const kindMismatchMessage = (bulk: boolean) => {
  if (bulk) {
    return 'This request ID belongs to an individual generation';
  }
  return 'Use the bulk tools for this generation group';
};

/**
 * The summary count a member status contributes to.
 */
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

/**
 * Tallies member statuses into the summary counts shown for a group.
 */
const countStatuses = (items: readonly { status: string }[]): BulkCounts => {
  const counts = { active: 0, deleted: 0, failed: 0, queued: 0, ready: 0, unknown: 0 };
  for (const item of items) {
    counts[countCategory(item.status)] += 1;
  }
  return counts;
};

/**
 * Status of a group whose members have all settled, judged by how many succeeded and failed.
 */
const settledBulkStatus = (counts: BulkCounts) => {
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

/**
 * The first ready member, whose image represents the group in the gallery, or `null` while none is ready.
 */
const firstReadyRequestId = (items: readonly { request_id: string; status: string }[]) => {
  return Option.match(
    Array.findFirst(items, (item) => {
      return item.status === 'Ready';
    }),
    {
      onNone: () => {
        return null;
      },
      onSome: (item) => {
        return textOr(item.request_id, null);
      },
    },
  );
};

/**
 * Overall group status: work still in progress or needing attention wins over the settled outcome.
 */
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
  return settledBulkStatus(counts);
};

/**
 * Fails unless the requested group size is a whole number within the allowed range.
 */
export const requireBulkCount = (count: number): Result.Result<number, ValidationError> => {
  if (!Number.isInteger(count) || count < 1 || count > MAX_BULK_COUNT) {
    return Result.fail(new ValidationError(`Bulk count must be an integer from 1 to ${MAX_BULK_COUNT}`));
  }
  return Result.succeed(count);
};

/**
 * Fails unless the record is the requested kind, keeping group and individual tools from acting on each
 * other's records.
 */
export const requireGenerationKind = <Bulk extends boolean>(generation: BulkGeneration | Generation, bulk: Bulk): Result.Result<GenerationKind<Bulk>, ValidationError> => {
  if (!isGenerationKind(generation, bulk)) {
    return Result.fail(new ValidationError(kindMismatchMessage(bulk)));
  }
  return Result.succeed(generation);
};

/**
 * Fails when a resumed group request asks for a different size than the group was created with.
 */
export const requireMatchingBulkCount = (batch: BulkGeneration, count: number): Result.Result<void, ValidationError> => {
  if (batch.count !== count) {
    return Result.fail(new ValidationError('This bulk request ID already has a different count. Resume it with its original count; use a new request ID only for a new requested group.'));
  }
  return Result.void;
};

/**
 * Fails when an individual submission uses a request ID reserved for group members.
 */
export const requireSubmissionScope = (ref: GenerationRef, bulk = false): Result.Result<void, ValidationError> => {
  if (ref.requestId.startsWith(BULK_MEMBER_PREFIX) && !bulk) {
    return Result.fail(new ValidationError('Bulk member IDs are reserved; resume submission through the original group'));
  }
  return Result.void;
};

/**
 * Options for creating a new generation group.
 */
export interface BulkCreation {
  composition: Composition;
  count: number;
  nextId: () => string;
  now: string;
  ref: GenerationRef;
}

/**
 * Immutable membership and source snapshot for one explicitly requested group, plus the last projected
 * summary of its members.
 */
export class BulkGeneration {
  readonly isBulk = true;

  /**
   * The draft composition snapshot every member of the group is generated from.
   */
  get composition() {
    return new Composition(this.#record.snapshot ?? { id: this.#record.id });
  }

  /**
   * Number of members in the group.
   */
  get count() {
    return this.#record.members.length;
  }

  /**
   * Whether the group was deleted.
   */
  get deleted() {
    return this.#record.status === 'Deleted';
  }

  /**
   * Identities of the group members in submission order.
   */
  get members() {
    const draftId = this.#record.draft_id;
    return this.#record.members.map((id) => {
      return new GenerationRef(draftId, id);
    });
  }

  /**
   * The draft and request identity of the group itself.
   */
  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }

  #record: BulkRecord;

  /**
   * Wraps a stored record in an immutable snapshot so outside code cannot mutate it.
   */
  constructor(record: BulkRecord) {
    this.#record = immutableSnapshot(record);
  }

  /**
   * Creates a queued group with freshly allocated member IDs, validating the size and the composition first.
   */
  static create({ composition, count, nextId, now, ref }: BulkCreation) {
    return Result.gen(function* () {
      yield* requireBulkCount(count);
      const input = yield* composition.generationInput();
      const memberRefs = yield* Result.all(
        Array.makeBy(count, () => {
          return GenerationRef.make(ref.draftId, `${BULK_MEMBER_PREFIX}${nextId()}`);
        }),
      );
      return new BulkGeneration({
        ...ref.toJSON(),
        created: now,
        id: ref.requestId,
        kind: 'bulk',
        members: memberRefs.map((member) => {
          return member.requestId;
        }),
        snapshot: composition.toJSON(),
        status: 'Queued',
        submitted_prompt: input.prompt,
      });
    });
  }

  /**
   * Replaces the record with a tombstone that keeps only identity and membership, so members can still be
   * cleaned up.
   */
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

  /**
   * The full group view: summary, per-member items, prompt and whether clients should keep polling or
   * submitting.
   */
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

  /**
   * The card data the gallery shows, taken from the last projected summary so listing needs no member reads.
   */
  gallerySummary() {
    return this.summary();
  }

  /**
   * One entry per member with its position, status and any error; unsubmitted members show as queued.
   */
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

  /**
   * Stores the summary projected from the current members, unless the group is already deleted.
   */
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

  /**
   * Summarises the group from the given members, or from the last projection when none are given.
   */
  summary(jobs?: BulkMembers): BulkSummary {
    if (jobs === undefined) {
      return { ...this.summary([]), ...this.#record.projection };
    }
    const items = this.items(jobs);
    const counts = countStatuses(items);
    return {
      ...this.ref.toJSON(),
      count: this.count,
      counts,
      cover_request_id: firstReadyRequestId(items),
      created: textOr(this.#record.created, null),
      kind: 'bulk',
      prompt: this.#record.snapshot?.prompt ?? '',
      resolution: textOr(this.#record.snapshot?.resolution, '2k'),
      status: this.deleted ? 'Deleted' : bulkStatus(counts),
    };
  }

  /**
   * A detached copy of the stored record for persistence and responses.
   */
  toJSON() {
    return structuredClone(this.#record);
  }
}
