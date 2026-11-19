import { DateTime, Effect, Option, Struct } from 'effect';

import { type BulkDependencies, loadBatch, project } from '@/features/generations/lib/bulk-records';
import { Generation } from '@/features/generations/model/generation';
import { isSingleGeneration } from '@/features/generations/model/generation-record';
import { encodeGenerationRef, GenerationRef } from '@/shared/model/identity';
import type { Resolution } from '@/shared/model/schemas';

/**
 * A member slot to remove while deleting its group.
 */
interface MemberRemoval {
  readonly batchRef: GenerationRef;
  readonly index: number;
  readonly member: GenerationRef;
  readonly resolution: Resolution;
}

/**
 * Re-projects the group a member belongs to after the member changed; individual generations and deleted
 * groups are left alone.
 */
export const refreshMember = Effect.fn('Bulk.refreshMember')(function* (dependencies: BulkDependencies, ref: GenerationRef) {
  const job = yield* dependencies.records.get(ref);
  const batchId = Option.flatMapNullishOr(Option.filter(job, isSingleGeneration), Struct.get('batch_id'));

  if (Option.isNone(batchId)) {
    return;
  }

  const batch = yield* loadBatch(dependencies, GenerationRef.make({ draftId: ref.draftId, requestId: batchId.value }), true);

  if (batch.isDeleted) {
    return;
  }

  yield* project(dependencies, batch);
});

/**
 * Builds the operation that deletes one member and refreshes its group summary.
 */
export const deleteItemOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.deleteItem')(function* (ref: GenerationRef) {
    const deletion = yield* dependencies.generations.deleteGeneration(ref);
    yield* refreshMember(dependencies, ref);

    return deletion;
  });
};

/**
 * Deletes one member of a deleted group. Members never submitted get a tombstone so a late resume cannot
 * submit them.
 */
const removeMember = Effect.fn('Bulk.removeMember')(function* (dependencies: BulkDependencies, { batchRef, index, member, resolution }: MemberRemoval) {
  const job = yield* dependencies.records.get(member);

  if (Option.isSome(job)) {
    yield* dependencies.generations.deleteGeneration(member);

    return;
  }

  const deletedAt = yield* DateTime.now;
  yield* dependencies.records.save(
    Generation.make({
      batch_id: batchRef.requestId,
      batch_index: index + 1,
      created: deletedAt,
      deleted_at: deletedAt,
      draft_id: member.draftId,
      id: member.requestId,
      resolution,
      status: 'Deleted',
    }),
  );
});

/**
 * Builds the operation that deletes a group and every member. Running BFL jobs are not cancelled.
 */
export const deleteOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.delete')(function* (ref: GenerationRef) {
    const batch = yield* loadBatch(dependencies, ref, true);
    const { resolution } = batch.summary();
    const now = yield* DateTime.now;
    yield* dependencies.records.save(batch.delete(now));

    yield* Effect.forEach(
      batch.memberRefs,
      (member, index) => {
        return removeMember(dependencies, { batchRef: ref, index, member, resolution });
      },
      { concurrency: 1, discard: true },
    );

    const wire = yield* encodeGenerationRef(ref);

    return { ...wire, count: batch.count, deleted: true as const, kind: 'bulk' as const, status: 'Deleted' as const };
  });
};
