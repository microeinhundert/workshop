import { Effect, Option, Predicate } from 'effect';

import { type BulkDependencies, loadBatch, project } from '@/features/generations/lib/bulk-records';
import { Generation } from '@/features/generations/model/generation';
import { presentText } from '@/shared/lib/text';
import { GenerationRef } from '@/shared/model/identity';

/**
 * A member slot to remove while deleting its group.
 */
interface MemberRemoval {
  batchRef: GenerationRef;
  index: number;
  member: GenerationRef;
}

/**
 * Re-projects the group a member belongs to after the member changed; individual generations and deleted
 * groups are left alone.
 */
export const refreshMember = Effect.fn('Bulk.refreshMember')(function* (dependencies: BulkDependencies, ref: GenerationRef) {
  const job = yield* dependencies.records.get(ref);

  if (Predicate.isNull(job) || job.isBulk) {
    return;
  }

  const batchId = presentText(job.toJSON().batch_id);

  if (Option.isNone(batchId)) {
    return;
  }

  const batch = yield* loadBatch(dependencies, new GenerationRef(ref.draftId, batchId.value), true);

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
const removeMember = Effect.fn('Bulk.removeMember')(function* (dependencies: BulkDependencies, { batchRef, index, member }: MemberRemoval) {
  const job = yield* dependencies.records.get(member);

  if (Predicate.isNotNull(job)) {
    yield* dependencies.generations.deleteGeneration(member);

    return;
  }

  const deletedAt = yield* dependencies.time.timestamp;
  yield* dependencies.records.save(
    new Generation({
      batch_id: batchRef.requestId,
      batch_index: index + 1,
      deleted_at: deletedAt,
      draft_id: member.draftId,
      id: member.requestId,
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
    batch.delete(yield* dependencies.time.timestamp);
    yield* dependencies.records.save(batch);

    yield* Effect.forEach(
      batch.members,
      (member, index) => {
        return removeMember(dependencies, { batchRef: ref, index, member });
      },
      { discard: true },
    );

    return { ...ref.toJSON(), count: batch.count, deleted: true, kind: 'bulk', status: 'Deleted' };
  });
};
