import { Effect } from 'effect';

import { requireSavedBflKey } from '@/features/connections/lib/saved-bfl-key';
import type { DraftService } from '@/features/drafts/lib/draft-service';
import type { Composition } from '@/features/drafts/model/composition';
import { domain } from '@/shared/lib/domain-effect';

/**
 * Shown when a new generation or group is requested before a BFL key was saved.
 */
const CONNECT_BFL = 'Connect BFL on the private setup page first';

/**
 * Checks everything a paid submission needs before anything is claimed: a complete input, every stored reference
 * and the BFL connection. Single generations and groups both pass through it, so neither can reserve a request ID
 * it could not submit; it returns what the provider is sent.
 */
export const prepareSubmission = Effect.fn('Generations.prepareSubmission')(function* (drafts: (typeof DraftService)['Service'], composition: Composition) {
  const input = yield* domain(() => {
    return composition.generationInput();
  });

  const images = yield* drafts.loadReferences(composition.referenceImages);
  const key = yield* requireSavedBflKey(CONNECT_BFL);

  return { images, input, key };
});
