import { Effect } from 'effect';

import type { GenerationRecord } from '@/features/generations/model/generation-record';
import { Generations } from '@/features/generations/model/generation-repository';
import { requireWritten } from '@/features/generations/model/save-outcome';
import { domain } from '@/shared/lib/domain-effect';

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
