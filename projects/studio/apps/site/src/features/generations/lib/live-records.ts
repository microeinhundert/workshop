import { Effect } from 'effect';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { requireWritten, SAVE_OUTCOME } from '#src/features/generations/model/save-outcome.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * Saves a generation or group record that must still be live: observed progress, the generation that points at a
 * freshly stored original, and a group's projected summary. A record deleted meanwhile is left as its tombstone and
 * the save fails as not found, ending the operation that would have revived it.
 */
export const saveLiveRecord = Effect.fn('Generations.saveLiveRecord')(function* (record: GenerationRecord) {
  const generations = yield* Generations;
  const outcome = yield* generations.save(record);

  return yield* domain(() => {
    return requireWritten(outcome);
  });
});

/**
 * Saves a generation record that must still be live and unfinished, such as a failure found late: a record deleted
 * meanwhile fails the save as not found, and one finished meanwhile (`Ready`) is left as it is. Answers whether the
 * stored record was kept, so the caller reports that stored record's outcome instead of its own.
 */
export const saveUnfinishedRecord = Effect.fn('Generations.saveUnfinishedRecord')(function* (record: GenerationRecord) {
  const generations = yield* Generations;
  const outcome = yield* generations.saveUnfinished(record);

  yield* domain(() => {
    return requireWritten(outcome);
  });

  return SAVE_OUTCOME.$is('Kept')(outcome);
});
