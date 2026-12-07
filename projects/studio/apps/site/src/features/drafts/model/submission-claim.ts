import { Array, type DateTime, Option, pipe, Predicate, Result } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import { imageIdsOf } from '#src/features/drafts/model/draft-image-ids.ts';
import type { RequestId } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The claim a submission lays on its draft: the request about to be submitted, whether it is an individual
 * generation and, if the draft names another request that may be replaced, that request.
 */
export interface SubmissionClaim {
  readonly isIndividual: boolean;
  readonly requestId: RequestId;
  readonly supersedes: Option.Option<RequestId>;
}

/**
 * A draft and the claim a request makes on it.
 */
interface DraftClaim {
  readonly claim: SubmissionClaim;
  readonly draft: Composition;
}

/**
 * Whether the draft names no request.
 */
const namesNoRequest: Predicate.Predicate<DraftClaim> = ({ draft }) => {
  return Predicate.isUndefined(draft.lastJob);
};

/**
 * Whether the request the draft names is the claiming request itself.
 */
const namesClaimingRequest: Predicate.Predicate<DraftClaim> = ({ claim, draft }) => {
  return draft.lastJob === claim.requestId;
};

/**
 * Whether the request the draft names is the one the claim supersedes.
 */
const namesSupersededRequest: Predicate.Predicate<DraftClaim> = ({ claim, draft }) => {
  return Option.contains(claim.supersedes, draft.lastJob);
};

/**
 * Whether the draft names no request, the claiming request or the superseded one.
 */
const isFree: Predicate.Predicate<DraftClaim> = pipe(namesNoRequest, Predicate.or(namesClaimingRequest), Predicate.or(namesSupersededRequest));

/**
 * Whether the draft is free for the claim: it names no request, the claiming request itself or the request the claim
 * supersedes.
 */
const isFreeFor = (draft: Composition, claim: SubmissionClaim) => {
  return isFree({
    claim,
    draft,
  });
};

/**
 * Fails when another request that still stands was submitted from the draft: one draft renders one individual
 * generation at a time, so a second request ID can never pay for the same composition twice.
 */
export const requireUnclaimed = (draft: Composition, claim: SubmissionClaim): Result.Result<void, ValidationError> => {
  if (!isFreeFor(draft, claim)) {
    return Result.fail(
      ValidationError.make({
        message: `This draft already submitted request ${draft.lastJob}: poll that request, change its image with compose_edit or render it again with compose_repeat`,
      }),
    );
  }

  return Result.void;
};

/**
 * Claims the draft for the generation or group about to be submitted from it, recording the request as its
 * submitted one; a draft another standing request already claimed is refused.
 */
export const requireSubmissionClaim = (draft: Composition, claim: SubmissionClaim, now: DateTime.Utc): Result.Result<Composition, ValidationError> => {
  return Result.map(requireUnclaimed(draft, claim), () => {
    return draft.markSubmitted(
      claim.requestId,
      Option.liftPredicate(now, () => {
        return claim.isIndividual;
      }),
      now,
    );
  });
};

/**
 * Fails unless the draft still holds every upload the request was prepared with, so a claim never lets a request name an
 * upload the draft dropped meanwhile, which may be removed once nothing names it.
 */
export const requireHeldImages = (draft: Composition, prepared: Composition): Result.Result<void, ValidationError> => {
  const held = imageIdsOf(draft);

  const isHeld = Array.every(imageIdsOf(prepared), (imageId) => {
    return Array.contains(held, imageId);
  });

  if (!isHeld) {
    return Result.fail(
      ValidationError.make({
        message: 'The images of this draft changed while the request was being prepared: submit it again',
      }),
    );
  }

  return Result.void;
};
