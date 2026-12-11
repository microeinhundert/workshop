import { Array, DateTime, Effect, Option, Predicate } from 'effect';

import { readClaimComments } from '#src/features/claim/api/claim-comments.ts';
import { deleteComment, removeLabel } from '#src/features/claim/api/issue-writes.ts';
import { holdingOf } from '#src/features/claim/lib/claim-decisions.ts';
import type { Claim } from '#src/features/claim/model/claim-records.ts';
import type { IssueRef } from '#src/shared/model/github-issue-records.ts';
import { IN_PROGRESS_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * What an issue was like before a claim attempt posted anything: the ids of the claims on it, whether it carried the
 * label `in-progress` and whether its state was parked.
 */
export interface Snapshot {
  readonly hadLabel: boolean;
  readonly knownIds: readonly number[];
  readonly wasParked: boolean;
}

/**
 * Whether a claim is one the run's attempt posted: the run's and not on the issue before the attempt.
 */
const isNew = (run: string, snapshot: Snapshot) => {
  return (claim: Claim) => {
    return claim.run === run && !Array.contains(snapshot.knownIds, claim.id);
  };
};

/**
 * Undoes what a claim attempt of a run left that ended in no answer, whether or not it knows its post landed: deletes
 * the claims of the run that were not on the issue before the attempt (the claims of earlier attempts stay), and takes
 * the label `in-progress` off where it was not on the issue before and no live claim holds the issue now. Each delete
 * that fails is let go; a failed read ends the cleanup, which the caller lets go too.
 */
export const abandonClaim = Effect.fn('abandonClaim')(function* (ref: IssueRef, run: string, snapshot: Snapshot) {
  const { claims } = yield* readClaimComments(ref.repository, ref.issue);

  yield* Effect.forEach(
    Array.filter(claims, isNew(run, snapshot)),
    (claim) => {
      return deleteComment(ref.repository, claim.id).pipe(Effect.ignore);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const now = yield* DateTime.now;

  const holding = holdingOf(Array.filter(claims, Predicate.not(isNew(run, snapshot))), now);

  if (!snapshot.hadLabel && Option.isNone(holding)) {
    yield* removeLabel(ref, IN_PROGRESS_LABEL);
  }
});
