import type { StudioService } from '#src/app/lib/studio-service.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * Checks a generation once, as a poll that waits no time does: BFL is asked while the generation has no stored result,
 * and the outcome is saved.
 */
export const checkGeneration = (studio: Pick<(typeof StudioService)['Service'], 'waitForGeneration'>, ref: GenerationRef) => {
  return studio.waitForGeneration({
    draftId: ref.draftId,
    requestId: ref.requestId,
    waitSeconds: 0,
  });
};
