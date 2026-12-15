import { Array, DateTime, Effect, Function, Option } from 'effect';

import { findAddressedRecord } from '#src/features/generations/lib/addressed-record.ts';
import { groupOf, loadGroup, loadMembers, projectGroup, type RecordServices, salvage } from '#src/features/generations/lib/group-records.ts';
import { GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { GenerationGroup, GroupMembers } from '#src/features/generations/model/generation-group.ts';
import { requireStoredGeneration } from '#src/features/generations/model/generation-guards.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { GenerationDeletionSchema } from '#src/features/generations/model/generation-views.ts';
import type { GroupDeletionSchema } from '#src/features/generations/model/group-views.ts';
import { SAVE_OUTCOME } from '#src/features/generations/model/save-outcome.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { DELETION_TIMEOUT } from '#src/shared/model/deletion-windows.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { Results } from '#src/shared/model/result-store.ts';
import { NotFoundError, type StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * How many members of a group are deleted at once. A group keeps at most 500 images, so deleting them one after the
 * other could take 500 times as long as one removal; at this many at once, the 500 members take at most 63 rounds of
 * removals, each as long as its slowest removal (at most `DELETION_TIMEOUT`). "Rounds" is an upper bound: a slot that
 * finishes early takes the next member at once. The timer bounds the removals alone, not the save of each tombstone,
 * so the time of a group deletion is the removals' bound plus the saves, which the Worker's request limit bounds. A
 * removal that fails or times out does not stop the others; a defect ends the whole deletion and interrupts the
 * members in flight. The bound covers the removals only, not the reads and saves.
 */
export const MEMBER_DELETION_CONCURRENCY = 8;

/**
 * Tombstones a group whose every image was deleted, leaving its members' tombstones as they are. A group another
 * request deleted or erased meanwhile stays as that request left it.
 */
const deleteEmptiedGroup = Effect.fn('Generations.deleteEmptiedGroup')(function* (group: GenerationGroup) {
  const generations = yield* Generations;
  const now = yield* DateTime.now;

  // Every outcome is the same here: the group is gone afterwards, whoever wrote its tombstone.
  yield* generations.save(group.delete(now)).pipe(Effect.asVoid);
});

/**
 * Settles a group that is not deleted: one left without a member that was not deleted is deleted and named, any other
 * keeps its members, has its summary refreshed and is not named.
 */
const settleLiveGroup = Effect.fn('Generations.settleLiveGroup')(function* (services: RecordServices, group: GenerationGroup) {
  const members = yield* loadMembers(group);

  const hasImageLeft = Array.some(members, (member) => {
    return !member.isDeleted;
  });

  if (hasImageLeft) {
    yield* projectGroup(services.events, group);

    return Option.none<GenerationRef>();
  }

  yield* deleteEmptiedGroup(group);

  return Option.some(group.ref);
});

/**
 * Settles the group of a deleted generation, whose tombstone is saved (`groupOf` relies on its draft being confirmed),
 * and names the group when it is gone afterwards, so the caller can leave its page: a group deleted before, by an
 * earlier attempt or another request, is named, and a live group is settled (`settleLiveGroup`). An individual
 * generation has no group to name.
 */
const settleGroupOf = Effect.fn('Generations.settleGroupOf')(function* (services: RecordServices, ref: GenerationRef) {
  const found = yield* groupOf(ref);

  if (Option.isNone(found)) {
    return Option.none<GenerationRef>();
  }

  if (found.value.isDeleted) {
    return Option.some(found.value.ref);
  }

  return yield* settleLiveGroup(services, found.value);
});

/**
 * How a deletion leaves the group of the generation: `Settled` when the removal of the image fails or times out after
 * the tombstone is saved, the group is settled (`settleGroupOf`) before the deletion fails, with the failure of that
 * cleanup only logged; `Untouched` leaves the group to the caller.
 */
type GroupHandling = 'Settled' | 'Untouched';

/**
 * Removes the stored image of a deleted generation. Only this removal is bounded by `DELETION_TIMEOUT`.
 */
const removeImage = Effect.fn('Generations.removeImage')(function* (services: RecordServices, ref: GenerationRef, group: GroupHandling) {
  const results = yield* Results;

  yield* results.remove(ref).pipe(
    Effect.timeout(DELETION_TIMEOUT),
    Effect.mapError(failure),
    Effect.onError(() => {
      if (group !== 'Settled') {
        return Effect.void;
      }

      return salvage(settleGroupOf(services, ref));
    }),
  );
});

/**
 * Saves the tombstone of a generation and announces it when this save wrote it; a generation found already deleted or
 * erased is announced by the deletion that wrote its tombstone. Fails when the draft is not accessible or no
 * generation is stored.
 */
const tombstoneRecord = Effect.fn('Generations.tombstoneRecord')(function* (services: RecordServices, ref: GenerationRef) {
  const found = yield* findAddressedRecord(services.draftAccess, ref);

  const generation = yield* domain(() => {
    return requireStoredGeneration(found);
  });

  const now = yield* DateTime.now;
  const generations = yield* Generations;
  const outcome = yield* generations.save(generation.delete(now));

  if (SAVE_OUTCOME.$is('Written')(outcome)) {
    yield* services.events.publish(
      GenerationEventSchema.cases.GenerationDeleted.make({
        ref,
      }),
    );
  }
});

/**
 * Tombstones an individual generation and removes its stored image. It does not cancel or refund a running BFL job.
 * The order is the point: the tombstone is saved first, its announcement follows only a save that wrote it, and the
 * image goes last, so a removal that fails leaves the announcement made and a repeated deletion finds the tombstone and
 * only removes the image. Both steps run in one uninterruptible region: the service's `committed` already masks
 * interruption for its callers, the region keeps the order for any other caller, and `DELETION_TIMEOUT` interrupts a
 * removal whose storage does not answer, which fails the deletion after its tombstone and announcement stand. Only the
 * removal of the image is bounded by `DELETION_TIMEOUT`: the storage may still finish a removal the timeout cut, and
 * removal is idempotent, so a deletion that failed on it is repeated; the tombstone and its announcement are never cut
 * by the timer, and the save is bounded by the Worker's request limit alone. A deletion that fails before the
 * tombstone is saved (no accessible draft, no stored generation, a refused save) does not touch the group.
 */
const deleteRecord = Effect.fn('Generations.deleteRecord')(function* (services: RecordServices, ref: GenerationRef, group: GroupHandling) {
  yield* tombstoneRecord(services, ref).pipe(Effect.andThen(removeImage(services, ref, group)), Effect.uninterruptible);
});

/**
 * Builds the operation that deletes an individual generation. A group member's group stays with its summary
 * refreshed, unless the member was its last image: then the group is deleted with it. The deletion names the group
 * (`emptiedGroup`) whenever the group is gone afterwards: deleted by this attempt, by an earlier attempt whose removal
 * of the image failed, or by another request. When the removal of the image fails or times out, the group is settled
 * before the deletion fails (`removeImage`), so a retry finds it settled and names it.
 */
export const deleteOperation = (services: RecordServices) => {
  return Effect.fn('Generations.delete')(function* (ref: GenerationRef) {
    yield* deleteRecord(services, ref, 'Settled');
    const emptiedGroup = yield* settleGroupOf(services, ref);

    return GenerationDeletionSchema.make({
      ...ref,
      deleted: true,
      ...Option.match(emptiedGroup, {
        onNone: Function.constant({}),
        onSome: (group) => {
          return {
            emptiedGroup: group,
          };
        },
      }),
      status: 'Deleted',
    });
  });
};

/**
 * A member whose deletion failed, with its failure.
 */
interface MemberFailure {
  readonly error: StudioFailure;
  readonly ref: GenerationRef;
}

/**
 * Tombstones a group that is to be deleted with its members. A group that already is a tombstone stays one, so a
 * repeated deletion goes on to its members; a group erased meanwhile fails as not found.
 */
const tombstoneGroup = Effect.fn('Generations.tombstoneGroup')(function* (group: GenerationGroup) {
  const generations = yield* Generations;
  const now = yield* DateTime.now;
  const outcome = yield* generations.save(group.delete(now));

  if (SAVE_OUTCOME.$is('Missing')(outcome)) {
    return yield* NotFoundError.make({
      message: 'Job not found',
    });
  }
});

/**
 * Deletes the members, `MEMBER_DELETION_CONCURRENCY` at a time, and answers the typed failures of those that failed,
 * in member order.
 */
const deleteMembers = Effect.fn('Generations.deleteMembers')(function* (services: RecordServices, members: GroupMembers) {
  const [, failures] = yield* Effect.partition(
    members,
    (member) => {
      return deleteRecord(services, member.ref, 'Untouched').pipe(
        Effect.mapError((error): MemberFailure => {
          return {
            error,
            ref: member.ref,
          };
        }),
      );
    },
    {
      concurrency: MEMBER_DELETION_CONCURRENCY,
    },
  );

  return failures;
});

/**
 * Logs `group_member_deletions_failed` once for the member failures the deletion does not fail with, annotated with
 * the members' request ids and their failures' messages; no failure left, no log.
 */
const logDroppedFailures = Effect.fn('Generations.logDroppedFailures')(function* (dropped: readonly MemberFailure[]) {
  if (Array.isReadonlyArrayEmpty(dropped)) {
    return;
  }

  yield* Effect.logWarning('group_member_deletions_failed').pipe(
    Effect.annotateLogs({
      failures: Array.map(dropped, ({ error }) => {
        return error.message;
      }),
      members: Array.map(dropped, ({ ref }) => {
        return ref.requestId;
      }),
    }),
  );
});

/**
 * Builds the operation that deletes a group and every member, tombstoning the group first, so no request or repeat
 * adds to it afterwards. Every member is tried, `MEMBER_DELETION_CONCURRENCY` at a time, whether or not another
 * member's deletion failed with a typed failure; the deletion then fails with the first failure in member order and
 * logs the others once (`logDroppedFailures`); a defect ends the deletion as a defect and interrupts the members in
 * flight. A failed member leaves only itself with its image, and a deletion repeated after it finishes that
 * member, since `loadGroup` reads a tombstoned group. A deletion repeated after the group was deleted succeeds again;
 * a group erased meanwhile fails as not found. Running BFL jobs are not cancelled.
 */
export const deleteGroupOperation = (services: RecordServices) => {
  return Effect.fn('Generations.deleteGroup')(function* (ref: GenerationRef) {
    const group = yield* loadGroup(services.draftAccess, ref, true);
    yield* tombstoneGroup(group);
    const members = yield* loadMembers(group);

    const failures = yield* deleteMembers(services, members);

    yield* logDroppedFailures(Array.drop(failures, 1));

    yield* Option.match(Array.head(failures), {
      onNone: Function.constant(Effect.void),
      onSome: ({ error }) => {
        return Effect.fail(error);
      },
    });

    const deletion: Omit<typeof GroupDeletionSchema.Type, 'viewUrl'> = {
      ...ref,
      count: Array.length(members),
      deleted: true,
      kind: 'group',
      status: 'Deleted',
    };

    return deletion;
  });
};
