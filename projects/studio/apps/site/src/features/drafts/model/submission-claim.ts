import { DateTime, Duration, Option, pipe, Predicate, Result, Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { RequestId } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { SUBMISSION_GRACE } from '#src/shared/model/submission-windows.ts';

/**
 * The claim a submission lays on its draft: the request about to be submitted and, if the draft names another request
 * that may be replaced, that request.
 */
export interface SubmissionClaim {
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
 * Whether a request claimed the draft less than `SUBMISSION_GRACE` ago: while that request has no record, its
 * submission, individual or group, is about to write one, so the claim still holds the draft. A new submission and
 * draft deletion both judge a claim without a record by this bound; an older one was abandoned.
 */
export const isRecentClaim = ({ claimedAt, lastJob }: Composition, now: DateTime.Utc) => {
  if (Predicate.isUndefined(lastJob)) {
    return false;
  }

  return Option.exists(claimedAt, (at) => {
    return Duration.isLessThan(DateTime.distance(at, now), SUBMISSION_GRACE);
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
    return draft.markSubmitted(claim.requestId, now);
  });
};

/**
 * The prepared plan excludes claim bookkeeping so concurrent retries of one request can share the winner.
 */
const samePlan = Schema.toEquivalence(Schema.Struct(Struct.omit(COMPOSITION_FIELDS, ['claimedAt', 'lastJob', 'updated'])));

/**
 * Rechecks the entire plan at the draft write, after loading references and preparing the provider request.
 */
export const requireCurrentPlan = (draft: Composition, prepared: Composition): Result.Result<void, ValidationError> => {
  if (!samePlan(draft, prepared)) {
    return Result.fail(
      ValidationError.make({
        message: 'The draft changed during preparation. Review the current plan before submitting.',
      }),
    );
  }

  return Result.void;
};
