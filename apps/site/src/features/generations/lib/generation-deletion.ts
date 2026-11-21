import { DateTime, Effect, Option } from 'effect';

import type { Resolution } from '#src/features/drafts/model/resolution.ts';
import { loadGroup, type RecordServices, refreshGroupOf } from '#src/features/generations/lib/group-records.ts';
import { GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { requireStoredGeneration } from '#src/features/generations/model/generation-guards.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { Results } from '#src/shared/model/result-store.ts';

/**
 * A member slot to remove while deleting its group.
 */
interface MemberRemoval {
  readonly groupRef: GenerationRef;
  readonly index: number;
  readonly member: GenerationRef;
  readonly resolution: Resolution;
}

/**
 * Tombstones an individual generation and removes its stored image, leaving its group alone. It does not cancel or
 * refund a running BFL job.
 */
const deleteRecord = Effect.fn('Generations.deleteRecord')(function* (services: RecordServices, ref: GenerationRef) {
  yield* services.draftAccess.composition(ref.draftId);
  const generations = yield* Generations;
  const found = yield* generations.get(ref);

  const generation = yield* domain(() => {
    return requireStoredGeneration(found);
  });

  const now = yield* DateTime.now;
  yield* generations.save(generation.delete(now));
  const results = yield* Results;
  yield* results.remove(ref);
  yield* services.events.publish(
    GenerationEventSchema.cases.GenerationDeleted.make({
      ref,
    }),
  );
});

/**
 * Deletes one member of a deleted group. Members never submitted get a tombstone so a late resume cannot submit
 * them.
 */
const removeMember = Effect.fn('Generations.removeMember')(function* (services: RecordServices, { groupRef, index, member, resolution }: MemberRemoval) {
  const generations = yield* Generations;
  const job = yield* generations.get(member);

  if (Option.isSome(job)) {
    yield* deleteRecord(services, member);

    return;
  }

  const deletedAt = yield* DateTime.now;
  yield* generations.save(
    Generation.make({
      ...member,
      batchId: groupRef.requestId,
      batchIndex: index + 1,
      created: deletedAt,
      deletedAt,
      resolution,
      status: 'Deleted',
    }),
  );
});

/**
 * Builds the operation that deletes an individual generation; a group member's group stays and its summary is
 * refreshed.
 */
export const deleteOperation = (services: RecordServices) => {
  return Effect.fn('Generations.delete')(function* (ref: GenerationRef) {
    yield* deleteRecord(services, ref);
    yield* refreshGroupOf(services, ref);

    return {
      ...ref,
      deleted: true as const,
      status: 'Deleted' as const,
    };
  });
};

/**
 * Builds the operation that deletes a group and every member, tombstoning the group first. Running BFL jobs are not
 * cancelled.
 */
export const deleteGroupOperation = (services: RecordServices) => {
  return Effect.fn('Generations.deleteGroup')(function* (ref: GenerationRef) {
    const group = yield* loadGroup(services.draftAccess, ref, true);
    const generations = yield* Generations;
    const now = yield* DateTime.now;
    yield* generations.save(group.delete(now));

    yield* Effect.forEach(
      group.memberRefs,
      (member, index) => {
        return removeMember(services, {
          groupRef: ref,
          index,
          member,
          resolution: group.resolution,
        });
      },
      {
        concurrency: 1,
        discard: true,
      },
    );

    return {
      ...ref,
      count: group.count,
      deleted: true as const,
      kind: 'bulk' as const,
      status: 'Deleted' as const,
    };
  });
};
