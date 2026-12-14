import { Effect } from 'effect';

import { type GenerationRecord, requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import { type StandingRecord, storedAfter } from '#src/features/generations/model/save-outcome.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * Saves a generation or group record that must still exist and answers the record that stands afterwards, with
 * whether this save wrote it: the saved one, or the stored one the save may not follow, such as a result another poll
 * stored meanwhile (`SaveOutcome`). A
 * record deleted or erased meanwhile stays as it is and the save fails as not found, ending the operation that would
 * have revived it.
 */
export const saveLiveRecord = Effect.fn('Generations.saveLiveRecord')(function* (record: GenerationRecord) {
  const generations = yield* Generations;
  const outcome = yield* generations.save(record);

  return yield* domain(() => {
    return storedAfter(record)(outcome);
  });
});

/**
 * Saves an individual generation like `saveLiveRecord` and answers the generation that stands afterwards, with whether
 * this save wrote it.
 */
export const saveLiveGeneration = Effect.fn('Generations.saveLiveGeneration')(function* (generation: Generation) {
  const { isWritten, record } = yield* saveLiveRecord(generation);

  const standing: StandingRecord<Generation> = {
    isWritten,
    record: yield* domain(() => {
      return requireSingleGeneration(record);
    }),
  };

  return standing;
});
