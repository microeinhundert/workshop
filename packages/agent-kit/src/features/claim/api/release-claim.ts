import { Array, Effect, Option, Result } from 'effect';

import { readClaimComments } from '#src/features/claim/api/claim-comments.ts';
import { deleteComment } from '#src/features/claim/api/issue-writes.ts';
import type { Claim } from '#src/features/claim/model/claim-records.ts';
import type { IssueRef } from '#src/shared/model/github-issue-records.ts';

/**
 * The claims of a run on an issue, as the comments list them now.
 */
const claimsOfRun = Effect.fn('claimsOfRun')(function* (ref: IssueRef, run: string) {
  const listing = yield* readClaimComments(ref.repository, ref.issue);

  return Array.filter(listing.claims, (claim) => {
    return claim.run === run;
  });
});

/**
 * Deletes the given claims of a run, which are comments of the repository: how many. A delete GitHub refuses is no
 * failure where the comment is gone anyway (another run or a person deleted it meanwhile): the claims are listed again,
 * and only a claim of the run that is still there fails the delete.
 */
export const deleteClaims = Effect.fn('deleteClaims')(function* (ref: IssueRef, run: string, claims: readonly Claim[]) {
  const outcomes = yield* Effect.forEach(
    claims,
    (claim) => {
      return Effect.result(deleteComment(ref.repository, claim.id));
    },
    {
      concurrency: 1,
    },
  );

  const refused = Array.findFirst(outcomes, Result.isFailure);

  if (Option.isNone(refused)) {
    return claims.length;
  }

  const remaining = yield* claimsOfRun(ref, run);

  if (Array.isReadonlyArrayNonEmpty(remaining)) {
    return yield* refused.value.failure;
  }

  return claims.length;
});

/**
 * Deletes every claim comment of a run on an issue, none being no failure: how many it deleted.
 */
export const releaseClaim = Effect.fn('releaseClaim')(function* (ref: IssueRef, run: string) {
  const claims = yield* claimsOfRun(ref, run);

  return yield* deleteClaims(ref, run, claims);
});
