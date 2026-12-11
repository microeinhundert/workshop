import { Array, Console, DateTime, Effect, Function, Option, Predicate } from 'effect';

import { readClaimComments } from '#src/features/claim/api/claim-comments.ts';
import { deleteComment, removeLabel } from '#src/features/claim/api/issue-writes.ts';
import { holdingOf, judgedAt } from '#src/features/claim/lib/claim-decisions.ts';
import type { Claim } from '#src/features/claim/model/claim-records.ts';
import type { IssueRef } from '#src/shared/model/github-issue-records.ts';
import { IN_PROGRESS_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * What an issue was like before a claim attempt posted anything: whether it carried the label `in-progress`.
 */
export interface Snapshot {
  readonly hadLabel: boolean;
}

/**
 * Which claim comments an attempt posted: its random id (every claim it posts carries it in its marker), and the id of
 * the comment where the post's answer came.
 */
export interface Posted {
  readonly attempt: string;
  readonly commentId: Option.Option<number>;
}

/**
 * Lets a failed step of a cleanup go, saying so on standard error, so that the exit says a claim may be left.
 */
const warned = (step: string) => {
  return Effect.tapError(() => {
    return Console.error(`claim: could not ${step}; run release to be sure no claim of this attempt is left.`);
  });
};

/**
 * Whether a claim is one this attempt posted: it carries the attempt's id, or is the comment the post answered with.
 */
const isPostedBy = (posted: Posted) => {
  return (claim: Claim) => {
    return claim.attempt === posted.attempt || Option.contains(posted.commentId, claim.id);
  };
};

/**
 * Undoes what a claim attempt that ended in no answer left. Where the post's answer came, its comment is deleted at
 * once by its id, with no listing; then the claims are listed and any that carry this attempt's id are deleted (where
 * the answer never came, these are all there are), never a claim of another attempt of the same run. The label
 * `in-progress` goes off where it was not on the issue before and no live claim of another attempt holds it now, judged
 * at the same time as every other read. A failed step is let go with a line on standard error.
 */
export const abandonClaim = Effect.fn('abandonClaim')(function* (ref: IssueRef, posted: Posted, snapshot: Snapshot) {
  yield* Option.match(posted.commentId, {
    onNone: Function.constant(Effect.void),
    onSome: (id) => {
      return deleteComment(ref.repository, id).pipe(warned('delete the claim just posted'), Effect.ignore);
    },
  });

  const { claims } = yield* readClaimComments(ref.repository, ref.issue);

  yield* Effect.forEach(
    Array.filter(claims, isPostedBy(posted)),
    (claim) => {
      return deleteComment(ref.repository, claim.id).pipe(warned('delete a claim of this attempt'), Effect.ignore);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const clock = yield* DateTime.now;
  const others = Array.filter(claims, Predicate.not(isPostedBy(posted)));

  if (!snapshot.hadLabel && Option.isNone(holdingOf(others, judgedAt(clock, claims)))) {
    yield* removeLabel(ref, IN_PROGRESS_LABEL).pipe(warned('take the label in-progress off'), Effect.ignore);
  }
});

/**
 * Runs the cleanup of a claim attempt, which never fails: where it cannot finish, it says so on standard error.
 */
export const cleanUp = (ref: IssueRef, posted: Posted, snapshot: Snapshot) => {
  return abandonClaim(ref, posted, snapshot).pipe(warned('clean up'), Effect.ignore);
};
