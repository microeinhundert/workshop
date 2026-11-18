import { Effect } from 'effect';

import { requireStoredResult } from '@/features/generations/lib/guards';
import { domain } from '@/shared/lib/effects';
import type { GenerationRef } from '@/shared/model/identity';
import type { ResultStore } from '@/shared/model/ports';

/**
 * Size and type of a generation's stored original, failing while the result has not been saved yet.
 */
export const storedResultMetadata = Effect.fnUntraced(function* (results: ResultStore, ref: GenerationRef) {
  const found = yield* results.head(ref);

  return yield* domain(() => {
    return requireStoredResult(found);
  });
});
