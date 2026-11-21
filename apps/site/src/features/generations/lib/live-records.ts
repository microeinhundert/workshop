import { domain } from '@studio/shared/lib/domain-effect.ts';
import { Effect } from 'effect';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { requireWritten } from '#src/features/generations/model/save-outcome.ts';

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
