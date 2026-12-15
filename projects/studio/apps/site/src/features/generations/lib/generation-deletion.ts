import { Array, DateTime, Effect, Function, Option } from 'effect';

import { findAddressedRecord } from '#src/features/generations/lib/addressed-record.ts';
import { liveGroupOf, loadGroup, loadMembers, projectGroup, type RecordServices, salvage } from '#src/features/generations/lib/group-records.ts';
import { GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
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
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * How many members of a group are deleted at once. A group keeps at most 500 images, so deleting them one after the
 * other could take 500 times as long as one removal; at this many at once, the 500 members take at most 63 rounds of
 * removals, each as long as its slowest removal (at most `DELETION_TIMEOUT`). "Rounds" is an upper bound: a slot that
 * finishes early takes the next member at once. The timer bounds the removals alone, not the save of each tombstone,
 * so the time of a group deletion is the removals' bound plus the saves, which the Worker's request limit bounds. A
 * removal that fails or hangs does not stop the others: every member is tried within this bound.
 */
export const MEMBER_DELETION_CONCURRENCY = 8;

/**
 * Tombstones an individual generation and removes its stored image, leaving its group alone. The deletion that wrote
 * the tombstone announces it; one that found the generation already deleted or erased only removes what is stored. It
 * does not cancel or refund a running BFL job. Only the removal of the image is bounded by `DELETION_TIMEOUT`: the
 * storage may still finish a removal the timeout cut, and removal is idempotent, so a deletion that failed on it is
 * repeated; the tombstone and its announcement are never cut by the timer, and the save is bounded by the Worker's
 * request limit alone.
 */
const deleteRecord = Effect.fn('Generations.deleteRecord')(function* (services: RecordServices, ref: GenerationRef) {
  const found = yield* findAddressedRecord(services.draftAccess, ref);

  const generation = yield* domain(() => {
    return requireStoredGeneration(found);
  });

  const now = yield* DateTime.now;
  const generations = yield* Generations;
  const results = yield* Results;

  // The order is the point: the tombstone is saved first, its announcement follows only a save that wrote it, and the
  // image goes last, so a removal that fails leaves the announcement made and a repeated deletion finds the tombstone
  // and only removes the image. The service's `committed` already masks interruption for its callers; the region keeps
  // the order for any other caller, and `DELETION_TIMEOUT` interrupts a removal whose storage does not answer, which
  // fails the deletion after its tombstone and announcement stand.
  yield* Effect.gen(function* () {
    const outcome = yield* generations.save(generation.delete(now));

    if (SAVE_OUTCOME.$is('Written')(outcome)) {
      yield* services.events.publish(
        GenerationEventSchema.cases.GenerationDeleted.make({
          ref,
        }),
      );
    }

    yield* results.remove(ref).pipe(Effect.timeout(DELETION_TIMEOUT), Effect.mapError(failure));
  }).pipe(Effect.uninterruptible);
});

/**
 * Tombstones a group whose every image was deleted, leaving its members' tombstones as they are, and names it. A group
 * another request deleted or erased meanwhile is not named: that request reports it.
 */
const deleteEmptiedGroup = Effect.fn('Generations.deleteEmptiedGroup')(function* (group: GenerationGroup) {
  const generations = yield* Generations;
  const now = yield* DateTime.now;
  const outcome = yield* generations.save(group.delete(now));

  if (!SAVE_OUTCOME.$is('Written')(outcome)) {
    return Option.none<GenerationRef>();
  }

  return Option.some(group.ref);
});

/**
 * Settles the group of a deleted generation: a group left without a member that was not deleted is deleted too and
 * named, so the caller can leave its page; any other group keeps its members and its summary is refreshed.
 */
const settleGroupOf = Effect.fn('Generations.settleGroupOf')(function* (services: RecordServices, ref: GenerationRef) {
  const found = yield* liveGroupOf(ref);

  if (Option.isNone(found)) {
    return Option.none<GenerationRef>();
  }

  const members = yield* loadMembers(found.value);

  const hasImageLeft = Array.some(members, (member) => {
    return !member.isDeleted;
  });

  if (hasImageLeft) {
    yield* projectGroup(services.events, found.value);

    return Option.none<GenerationRef>();
  }

  return yield* deleteEmptiedGroup(found.value);
});

/**
 * Builds the operation that deletes an individual generation. A group member's group stays with its summary
 * refreshed, unless the member was its last image: then the group is deleted with it and the deletion names it. Once
 * the tombstone is saved the group is settled also when the removal of the image fails, but only the attempt whose
 * removal succeeds names the emptied group: a retry finds the group already deleted and does not.
 */
export const deleteOperation = (services: RecordServices) => {
  return Effect.fn('Generations.delete')(function* (ref: GenerationRef) {
    // Once the tombstone is saved the group is settled whether or not the image's removal then failed, so a group
    // left without an image is deleted and a retry finds it gone; the cleanup of `onError` is uninterruptible and its
    // own failure is only logged.
    yield* deleteRecord(services, ref).pipe(
      Effect.onError(() => {
        return salvage(settleGroupOf(services, ref));
      }),
    );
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
 * Builds the operation that deletes a group and every member, tombstoning the group first, so no request or repeat
 * adds to it afterwards. Every member is tried, `MEMBER_DELETION_CONCURRENCY` at a time, whether or not another
 * member's deletion failed; the deletion then fails with the first failure in member order (a defect still ends it as
 * a defect). A failed member leaves only itself with its image, and a deletion repeated after it finishes that
 * member, since `loadGroup` reads a tombstoned group. A deletion repeated after the group was deleted succeeds again;
 * a group erased meanwhile fails as not found. Running BFL jobs are not cancelled.
 */
export const deleteGroupOperation = (services: RecordServices) => {
  return Effect.fn('Generations.deleteGroup')(function* (ref: GenerationRef) {
    const group = yield* loadGroup(services.draftAccess, ref, true);
    yield* tombstoneGroup(group);
    const members = yield* loadMembers(group);

    const [, failures] = yield* Effect.partition(
      members,
      (member) => {
        return deleteRecord(services, member.ref);
      },
      {
        concurrency: MEMBER_DELETION_CONCURRENCY,
      },
    );

    yield* Option.match(Array.head(failures), {
      onNone: Function.constant(Effect.void),
      onSome: Effect.fail,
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
