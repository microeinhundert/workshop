import { Array, DateTime, Effect } from 'effect';

import { findAddressedRecord } from '#src/features/generations/lib/addressed-record.ts';
import { loadGroup, loadMembers, type RecordServices, refreshGroupOf } from '#src/features/generations/lib/group-records.ts';
import { GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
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
 * Builds the operation that deletes an individual generation; a group member's group stays and its summary is
 * refreshed.
 */
export const deleteOperation = (services: RecordServices) => {
  return Effect.fn('Generations.delete')(function* (ref: GenerationRef) {
    yield* deleteRecord(services, ref);
    yield* refreshGroupOf(services, ref);

    return GenerationDeletionSchema.make({
      ...ref,
      deleted: true,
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
