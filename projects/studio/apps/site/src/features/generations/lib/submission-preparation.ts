import { Effect } from 'effect';

import { loadSavedBflKey } from '#src/features/connections/lib/saved-bfl-key.ts';
import type { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import { requireSubmissionPlan } from '#src/features/drafts/model/submission-plan.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * Shown when a new generation or group is requested before a BFL key was saved.
 */
const CONNECT_BFL = 'Connect BFL on the private setup page first';

/**
 * Checks everything a paid submission needs before anything is claimed: a complete input, every stored reference
 * normalized as it is sent and within the combined budget, and the BFL connection. Single generations and groups both
 * pass through it, so neither can reserve a request ID it could not submit; it returns what the provider is sent.
 */
export const prepareSubmission = Effect.fn('Generations.prepareSubmission')(function* (draft: (typeof DraftService)['Service'], composition: Composition, source: 'draft' | 'snapshot') {
  const input = yield* domain(() => {
    if (source !== 'draft') {
      return composition.requireGenerationInput();
    }

    return requireSubmissionPlan(composition);
  });

  const images = yield* draft.loadSubmissionReferences(composition.referenceImages);

  const key = yield* loadSavedBflKey(CONNECT_BFL);

  return {
    images,
    input,
    key,
  };
});
