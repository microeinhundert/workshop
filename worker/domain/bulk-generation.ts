import { Result } from 'effect';
import type { BulkRecord, BulkSummary } from './types.ts';
import type { Generation } from './generation.ts';
import { Composition } from './composition.ts';
import { GenerationRef } from './identity.ts';
import { isGenerationPending } from './generation.ts';
import { ValidationError } from './errors.ts';
import { immutableSnapshot } from '../shared/snapshot.ts';

export const MAX_BULK_COUNT = 50;

export const requireBulkCount = (
  count: number,
): Result.Result<number, ValidationError> =>
  Number.isInteger(count) && count >= 1 && count <= MAX_BULK_COUNT
    ? Result.succeed(count)
    : Result.fail(
        new ValidationError(
          `Bulk count must be an integer from 1 to ${MAX_BULK_COUNT}`,
        ),
      );
export function requireGenerationKind(
  generation: Generation | BulkGeneration,
  bulk: true,
): Result.Result<BulkGeneration, ValidationError>;
export function requireGenerationKind(
  generation: Generation | BulkGeneration,
  bulk: false,
): Result.Result<Generation, ValidationError>;
export function requireGenerationKind(
  generation: Generation | BulkGeneration,
  bulk: boolean,
): Result.Result<Generation | BulkGeneration, ValidationError> {
  return generation.isBulk === bulk
    ? Result.succeed(generation)
    : Result.fail(
        new ValidationError(
          bulk
            ? 'This request ID belongs to an individual generation'
            : 'Use the bulk tools for this generation group',
        ),
      );
}
export const requireMatchingBulkCount = (
  batch: BulkGeneration,
  count: number,
): Result.Result<void, ValidationError> =>
  batch.count === count
    ? Result.succeed(undefined)
    : Result.fail(
        new ValidationError(
          'This bulk request ID already has a different count. Resume it with its original count; use a new request ID only for a new requested group.',
        ),
      );
export const requireSubmissionScope = (
  ref: GenerationRef,
  bulk = false,
): Result.Result<void, ValidationError> =>
  ref.requestId.startsWith('bgi_') && !bulk
    ? Result.fail(
        new ValidationError(
          'Bulk member IDs are reserved; resume submission through the original group',
        ),
      )
    : Result.succeed(undefined);

/** Immutable membership and source snapshot for one explicitly requested group. */
export class BulkGeneration {
  #record: BulkRecord;
  constructor(record: BulkRecord) {
    this.#record = immutableSnapshot(record);
  }
  static create(
    ref: GenerationRef,
    composition: Composition,
    count: number,
    ids: () => string,
    now: string,
  ) {
    return Result.gen(function* () {
      yield* requireBulkCount(count);
      const input = yield* composition.generationInput();
      const members: string[] = [];
      for (let index = 0; index < count; index++)
        members.push(
          (yield* GenerationRef.make(ref.draftId, 'bgi_' + ids())).requestId,
        );
      return new BulkGeneration({
        ...ref.toJSON(),
        id: ref.requestId,
        kind: 'bulk',
        status: 'Queued',
        created: now,
        members,
        snapshot: composition.toJSON(),
        submitted_prompt: input.prompt,
      });
    });
  }
  get isBulk(): true {
    return true;
  }
  get deleted() {
    return this.#record.status === 'Deleted';
  }
  get ref() {
    return new GenerationRef(this.#record.draft_id, this.#record.id);
  }
  get count() {
    return this.#record.members.length;
  }
  get members() {
    return this.#record.members.map((id) => new GenerationRef(this.ref.draftId, id));
  }
  get composition() {
    return new Composition(this.#record.snapshot!);
  }
  delete(now: string) {
    this.#record = immutableSnapshot({
      ...this.ref.toJSON(),
      id: this.ref.requestId,
      kind: 'bulk',
      members: this.#record.members,
      status: 'Deleted',
      deleted_at: now,
    });
  }
  toJSON() {
    return structuredClone(this.#record);
  }
  items(jobs: readonly (Generation | null)[]) {
    return this.members.map((ref, index) => {
      const job = jobs[index]?.toJSON();
      return {
        ...ref.toJSON(),
        index: index + 1,
        status: job?.status || 'Queued',
        error: job?.error || job?.message || null,
      };
    });
  }
  observe(jobs: readonly (Generation | null)[]) {
    if (this.deleted) return;
    const { counts, status, cover_request_id } = this.summary(jobs);
    this.#record = immutableSnapshot({
      ...this.#record,
      projection: { counts, status, cover_request_id },
    });
  }
  summary(jobs?: readonly (Generation | null)[]): BulkSummary {
    if (jobs === undefined) return { ...this.summary([]), ...this.#record.projection };
    const items = this.items(jobs);
    const counts = {
      ready: 0,
      queued: 0,
      active: 0,
      failed: 0,
      unknown: 0,
      deleted: 0,
    };
    for (const item of items) {
      if (item.status === 'Ready') counts.ready++;
      else if (item.status === 'Queued') counts.queued++;
      else if (item.status === 'Deleted') counts.deleted++;
      else if (item.status === 'Unknown' || item.status === 'Submitting')
        counts.unknown++;
      else if (isGenerationPending(item.status)) counts.active++;
      else counts.failed++;
    }
    const status = counts.active
      ? 'Generating'
      : counts.queued
        ? 'Queued'
        : counts.unknown
          ? 'Needs attention'
          : counts.failed
            ? counts.ready
              ? 'Partial'
              : 'Failed'
            : counts.ready
              ? 'Ready'
              : 'Empty';
    return {
      ...this.ref.toJSON(),
      kind: 'bulk',
      count: this.count,
      counts,
      status: this.deleted ? 'Deleted' : status,
      created: this.#record.created || null,
      prompt: this.#record.snapshot?.prompt || '',
      resolution: this.#record.snapshot?.resolution || '2k',
      cover_request_id:
        items.find((item) => item.status === 'Ready')?.request_id || null,
    };
  }
  gallerySummary() {
    return this.summary();
  }
  detail(jobs: readonly (Generation | null)[]) {
    const summary = this.summary(jobs);
    return {
      ...summary,
      items: this.items(jobs),
      prompt_details: {
        text: this.#record.submitted_prompt || '',
        source: 'submitted' as const,
      },
      submission_remaining: this.deleted ? false : summary.counts.queued > 0,
      polling: {
        continue_polling: !this.deleted && summary.counts.active > 0,
        retry_after_seconds: 2,
      },
    };
  }
}
