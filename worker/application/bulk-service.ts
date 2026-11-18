import { Array, Context, Effect, Layer, Result } from 'effect';
import { Generations, Credentials, Time, Ids } from './ports.ts';
import { RecordAccess } from './record-access.ts';
import { DraftService } from './draft-service.ts';
import { GenerationService } from './generation-service.ts';
import { domain } from './effects.ts';
import {
  BulkGeneration,
  MAX_BULK_COUNT,
  requireSubmissionScope,
  requireBulkCount,
  requireGenerationKind,
  requireMatchingBulkCount,
} from '../domain/bulk-generation.ts';
import { Generation, isGenerationPending } from '../domain/generation.ts';
import { GenerationRef } from '../domain/identity.ts';
import { ValidationError } from '../domain/errors.ts';
import {
  requireGeneration,
  requireVisibleGeneration,
  requireBflConnection,
} from './guards.ts';
export const BULK_WORK_PER_CALL = 3;
const requirePollCursor = (cursor: number): Result.Result<void, ValidationError> =>
  Number.isInteger(cursor) && cursor >= 0 && cursor < MAX_BULK_COUNT
    ? Result.succeed(undefined)
    : Result.fail(
        new ValidationError(
          `Bulk poll cursor must be an integer from 0 to ${MAX_BULK_COUNT - 1}`,
        ),
      );
const make = Effect.gen(function* () {
  const records = yield* Generations,
    credentials = yield* Credentials,
    time = yield* Time,
    ids = yield* Ids;
  const access = yield* RecordAccess,
    drafts = yield* DraftService,
    generations = yield* GenerationService;
  const load = Effect.fn('Bulk.load')(function* (
    ref: GenerationRef,
    includeDeleted = false,
  ) {
    yield* access.composition(ref.draftId);
    const found = yield* records.get(ref);
    return yield* domain(() =>
      Result.gen(function* () {
        const value = yield* requireGeneration(found, 'Generation group not found');
        const batch = yield* requireGenerationKind(value, true);
        if (!includeDeleted) yield* requireVisibleGeneration(batch);
        return batch;
      }),
    );
  });
  const jobs = (batch: BulkGeneration) =>
    Effect.forEach(
      batch.members,
      (ref) =>
        records
          .get(ref)
          .pipe(
            Effect.flatMap((value) =>
              domain(() =>
                value ? requireGenerationKind(value, false) : Result.succeed(null),
              ),
            ),
          ),
      { concurrency: 6 },
    );
  const project = Effect.fn('Bulk.project')(function* (batch: BulkGeneration) {
    const children = yield* jobs(batch);
    batch.observe(children);
    if ((yield* records.save(batch)) === false) {
      const saved = yield* load(batch.ref, true);
      yield* domain(() => requireVisibleGeneration(saved));
    }
    return batch.detail(children);
  });
  const status = Effect.fn('Bulk.status')(function* (ref: GenerationRef) {
    const batch = yield* load(ref);
    return batch.detail(yield* jobs(batch));
  });
  const generate = Effect.fn('Bulk.generate')(function* (
    ref: GenerationRef,
    count: number,
  ) {
    yield* domain(() =>
      Result.gen(function* () {
        yield* requireBulkCount(count);
        yield* requireSubmissionScope(ref);
      }),
    );
    const composition = yield* access.composition(ref.draftId);
    let found = yield* records.get(ref);
    if (!found) {
      yield* domain(() => composition.generationInput());
      yield* drafts.loadReferences(composition.references);
      const key = yield* credentials.get();
      yield* domain(() =>
        requireBflConnection(key, 'Connect BFL on the private setup page first'),
      );
      const memberIds = yield* Effect.replicateEffect(ids.next, count);
      let index = 0;
      const now = yield* time.timestamp;
      const candidate = yield* domain(() =>
        BulkGeneration.create(ref, composition, count, () => memberIds[index++]!, now),
      );
      yield* records.claim(candidate);
      found = yield* records.get(ref);
    }
    const batch = yield* domain(() =>
      Result.gen(function* () {
        const value = yield* requireGeneration(found);
        const batch = yield* requireGenerationKind(value, true);
        yield* requireMatchingBulkCount(batch, count);
        yield* requireVisibleGeneration(batch);
        return batch;
      }),
    );
    const children = yield* jobs(batch);
    const queued = batch.members
      .map((member, index) => ({ member, index }))
      .filter(({ index }) => !children[index])
      .slice(0, BULK_WORK_PER_CALL);
    for (const { member, index } of queued) {
      yield* load(ref);
      yield* generations.generate(member, {
        composition: batch.composition,
        id: ref.requestId,
        index: index + 1,
      });
    }
    return yield* project(batch);
  });
  const poll = Effect.fn('Bulk.poll')(function* (ref: GenerationRef, cursor = 0) {
    yield* domain(() => requirePollCursor(cursor));
    const batch = yield* load(ref),
      children = yield* jobs(batch);
    const selected = Array.makeBy(
      batch.count,
      (offset) => (cursor + offset) % batch.count,
    )
      .filter((index) => isGenerationPending(children[index]?.toJSON().status))
      .slice(0, BULK_WORK_PER_CALL);
    const outcomes = yield* Effect.forEach(
      selected,
      (index) =>
        Effect.gen(function* () {
          const outcome = yield* Effect.result(
            generations.poll(batch.members[index]!, 5000),
          );
          return Result.mapError(outcome, (error) => ({
            index: index + 1,
            message: error.message,
          }));
        }),
      { concurrency: 1 },
    );
    const errors = outcomes.flatMap((outcome) =>
      Result.isFailure(outcome) ? [outcome.failure] : [],
    );
    return {
      ...(yield* project(batch)),
      poll_errors: errors,
      next_poll_cursor: selected.length ? (selected.at(-1)! + 1) % batch.count : 0,
    };
  });
  const refreshMember = Effect.fn('Bulk.refreshMember')(function* (ref: GenerationRef) {
    const job = yield* records.get(ref);
    if (!job || job.isBulk) return;
    const id = job.toJSON().batch_id;
    if (!id) return;
    const batch = yield* load(new GenerationRef(ref.draftId, id), true);
    if (!batch.deleted) yield* project(batch);
  });
  const deleteItem = Effect.fn('Bulk.deleteItem')(function* (ref: GenerationRef) {
    const value = yield* generations.deleteGeneration(ref);
    yield* refreshMember(ref);
    return value;
  });
  const remove = Effect.fn('Bulk.delete')(function* (ref: GenerationRef) {
    const batch = yield* load(ref, true);
    batch.delete(yield* time.timestamp);
    yield* records.save(batch);
    for (const [index, member] of batch.members.entries()) {
      const job = yield* records.get(member);
      if (job) yield* generations.deleteGeneration(member);
      else
        yield* records.save(
          new Generation({
            id: member.requestId,
            draft_id: member.draftId,
            status: 'Deleted',
            batch_id: ref.requestId,
            batch_index: index + 1,
            deleted_at: yield* time.timestamp,
          }),
        );
    }
    return {
      ...ref.toJSON(),
      kind: 'bulk',
      status: 'Deleted',
      deleted: true,
      count: batch.count,
    };
  });
  return { generate, status, poll, delete: remove, deleteItem, refreshMember };
});
export class BulkService extends Context.Service<
  BulkService,
  Effect.Success<typeof make>
>()('Studio/Bulk') {
  static readonly layer = Layer.effect(BulkService, make);
}
