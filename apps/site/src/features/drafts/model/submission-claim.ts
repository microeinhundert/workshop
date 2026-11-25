import { type DateTime, Predicate, Result } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { RequestId } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Fails when a different request was already submitted from the draft: one draft renders one individual generation,
 * so a second request ID can never pay for the same composition twice.
 */
export const requireUnclaimed = (draft: Composition, requestId: RequestId): Result.Result<void, ValidationError> => {
  if (Predicate.isNotUndefined(draft.lastJob) && draft.lastJob !== requestId) {
    return Result.fail(
      ValidationError.make({
        message: `This draft already submitted request ${draft.lastJob}: poll that request, change its image with compose_edit or render it again with compose_repeat`,
      }),
    );
  }

  return Result.void;
};

/**
 * Claims the draft for the individual generation about to be submitted from it, recording the request as its
 * submitted one; a draft another request already claimed is refused.
 */
export const claimSubmission = (draft: Composition, requestId: RequestId, now: DateTime.Utc): Result.Result<Composition, ValidationError> => {
  return Result.map(requireUnclaimed(draft, requestId), () => {
    return draft.markSubmitted(requestId, now);
  });
};
