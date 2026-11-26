import { Array, DateTime, Effect, Option } from 'effect';

import { findAddressedRecord } from '#src/features/generations/lib/addressed-record.ts';
import { liveGroupOf, loadGroup, loadMembers, projectGroup, type RecordServices, salvagingGroupOf } from '#src/features/generations/lib/group-records.ts';
import { GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { requireStoredGeneration } from '#src/features/generations/model/generation-guards.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { GenerationDeletionSchema } from '#src/features/generations/model/generation-views.ts';
import type { GroupDeletionSchema } from '#src/features/generations/model/group-views.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { Results } from '#src/shared/model/result-store.ts';

/**
 * Tombstones an individual generation and removes its stored image, leaving its group alone. It does not cancel or
 * refund a running BFL job.
 */
const deleteRecord = Effect.fn('Generations.deleteRecord')(function* (services: RecordServices, ref: GenerationRef) {
  const found = yield* findAddressedRecord(services.draftAccess, ref);

  const generation = yield* domain(() => {
    return requireStoredGeneration(found);
  });

  const now = yield* DateTime.now;
  const generations = yield* Generations;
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
 * Tombstones a group whose every image was deleted, leaving its members' tombstones as they are.
 */
const deleteEmptiedGroup = Effect.fn('Generations.deleteEmptiedGroup')(function* (group: GenerationGroup) {
  const generations = yield* Generations;
  const now = yield* DateTime.now;
  yield* generations.save(group.delete(now));

  return group.ref;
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

  const emptied = yield* deleteEmptiedGroup(found.value);

  return Option.some(emptied);
});

/**
 * Builds the operation that deletes an individual generation. A group member's group stays with its summary
 * refreshed, unless the member was its last image: then the group is deleted with it and the deletion names it.
 */
export const deleteOperation = (services: RecordServices) => {
  return Effect.fn('Generations.delete')(function* (ref: GenerationRef) {
    // A failed deletion only saves the summary: an emptied group is deleted by the attempt that can report it.
    yield* deleteRecord(services, ref).pipe(salvagingGroupOf(services, ref));
    const emptiedGroup = yield* settleGroupOf(services, ref);

    return GenerationDeletionSchema.make({
      ...ref,
      deleted: true,
      ...Option.match(emptiedGroup, {
        onNone: () => {
          return {};
        },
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
 * Builds the operation that deletes a group and every member, tombstoning the group first, so no request or repeat
 * adds to it afterwards. Running BFL jobs are not cancelled.
 */
export const deleteGroupOperation = (services: RecordServices) => {
  return Effect.fn('Generations.deleteGroup')(function* (ref: GenerationRef) {
    const group = yield* loadGroup(services.draftAccess, ref, true);
    const generations = yield* Generations;
    const now = yield* DateTime.now;
    yield* generations.save(group.delete(now));
    const members = yield* loadMembers(group);

    yield* Effect.forEach(
      members,
      (member) => {
        return deleteRecord(services, member.ref);
      },
      {
        concurrency: 1,
        discard: true,
      },
    );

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
