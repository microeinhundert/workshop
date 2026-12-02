import { Effect } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * Reads the record a reference addresses while confirming that its draft exists, both at once; a missing draft fails
 * with NotFoundError, and a missing record reads as none.
 */
export const findAddressedRecord = Effect.fn('Generations.findAddressedRecord')(function* (draftAccess: (typeof DraftAccess)['Service'], ref: GenerationRef) {
  const generations = yield* Generations;

  const [, found] = yield* Effect.all([draftAccess.confirm(ref.draftId), generations.get(ref)], {
    concurrency: 'unbounded',
  });

  return found;
});
