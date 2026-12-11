import { Array, DateTime, Duration, Effect, Function, Option, Result } from 'effect';

import { readClaimComments } from '#src/features/claim/api/claim-comments.ts';
import { addLabel, deleteComment, postComment } from '#src/features/claim/api/issue-writes.ts';
import { previousStateOf } from '#src/features/claim/api/task-state.ts';
import { decideClaim, type Holding, holdingOf, isLive } from '#src/features/claim/lib/claim-decisions.ts';
import { blockerOf, lossReasonOf } from '#src/features/claim/lib/claim-refusals.ts';
import { type Claim, claimBody } from '#src/features/claim/model/claim-records.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { decodeIssue, type IssueComment, type IssueRef } from '#src/shared/model/github-issue-records.ts';
import { IN_PROGRESS_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * How long a run waits between posting its claim and listing the claims, so that a claim posted just before shows in
 * the listing (`tooling/models/Claim.tla` assumes a listing after this delay shows every claim of a lower id).
 */
export const SETTLE_DELAY = Duration.seconds(3);

/**
 * What a run reads after the settle delay: the claims, the clock and who holds the task.
 */
interface Listing {
  readonly claims: readonly Claim[];
  readonly holding: Option.Option<Holding>;
  readonly now: DateTime.Utc;
}

/**
 * What a claim attempt needs: the issue, the run and for how long it claims.
 */
interface ClaimInput extends IssueRef {
  readonly run: string;
  readonly ttlMinutes: number;
}

/**
 * Deletes the claims that expired, anyone's. A claim that is gone already (someone else swept it) is no failure of the
 * claim that won, so a failed delete is let go.
 */
const sweepExpired = (repository: string, claims: readonly Claim[], now: DateTime.Utc) => {
  return Effect.forEach(
    Array.filter(claims, (claim) => {
      return !isLive(claim, now);
    }),
    (claim) => {
      return deleteComment(repository, claim.id).pipe(Effect.ignore);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * What a run that lost learns: why it did not win, where the claim it posted goes.
 */
const lose = Effect.fn('lose')(function* (input: ClaimInput, posted: IssueComment, holding: Option.Option<Holding>) {
  yield* deleteComment(input.repository, posted.id);

  return Result.fail(lossReasonOf(input, input.run, holding));
});

/**
 * What a run that won learns: that it holds the task until the end of its claims; the label `in-progress` goes on the
 * issue and the claims that expired go.
 */
const win = Effect.fn('win')(function* (input: ClaimInput, posted: IssueComment, listing: Listing) {
  yield* addLabel(input, IN_PROGRESS_LABEL);
  yield* sweepExpired(input.repository, listing.claims, listing.now);

  const own = DateTime.add(posted.created_at, {
    minutes: input.ttlMinutes,
  });

  const until = Option.match(listing.holding, {
    onNone: Function.constant(own),
    onSome: (held) => {
      return held.until;
    },
  });

  return Result.succeed({
    run: input.run,
    until,
  });
});

/**
 * What a run reads after the settle delay and decides on: the claims, judged at the later of its own clock and the time
 * GitHub gave the claim just posted, so that the clocks of a run and GitHub differ at most by what the margin allows.
 */
const settle = Effect.fn('settle')(function* (input: ClaimInput, posted: IssueComment) {
  yield* Effect.sleep(SETTLE_DELAY);

  const { claims } = yield* readClaimComments(input.repository, input.issue);
  const clock = yield* DateTime.now;
  const now = DateTime.max(clock, posted.created_at);

  const listing = {
    claims,
    holding: holdingOf(claims, now),
    now,
  };

  const mayHold = decideClaim({
    claims,
    mineId: posted.id,
    now,
    run: input.run,
  });

  if (mayHold) {
    return yield* win(input, posted, listing);
  }

  return yield* lose(input, posted, listing.holding);
});

/**
 * What stops a run from claiming an issue before it posts anything: the reason, none where the issue may be claimed.
 */
const readBlocker = Effect.fn('readBlocker')(function* (ref: IssueRef) {
  const gitHub = yield* GitHub;
  const issue = yield* gitHub.read(`repos/${ref.repository}/issues/${ref.issue}`, decodeIssue);
  const listing = yield* readClaimComments(ref.repository, ref.issue);

  return blockerOf(ref, issue, previousStateOf(listing));
});

/**
 * Posts a claim comment and decides on it, deleting the comment where the attempt ends in anything but an answer: a
 * failed read or write, or an interruption (`Effect.onError` runs on both). The claims posted before stay.
 */
const postAndSettle = Effect.fn('postAndSettle')(function* (input: ClaimInput) {
  const body = yield* claimBody({
    run: input.run,
    ttlMinutes: input.ttlMinutes,
  });

  const posted = yield* postComment(input, body);

  return yield* settle(input, posted).pipe(
    Effect.onError(() => {
      return deleteComment(input.repository, posted.id).pipe(Effect.ignore);
    }),
  );
});

/**
 * Claims an issue for a run, or renews the run's claim. It fails with the reason, posting nothing, where the issue may
 * not be claimed (`blockerOf`); otherwise it posts a claim comment, waits {@link SETTLE_DELAY}, lists the claims and
 * decides. A win puts the label `in-progress` on the issue, deletes the claims that expired and succeeds with the run
 * and when it holds the task until; a loss deletes the claim just posted, only that one, and fails with the reason
 * (`lossReasonOf`). Where the attempt breaks off after the post, the claim just posted is deleted too.
 */
export const claimTask = Effect.fn('claimTask')(function* (input: ClaimInput) {
  const blocker = yield* readBlocker(input);

  if (Option.isSome(blocker)) {
    return Result.fail(blocker.value);
  }

  return yield* postAndSettle(input);
});
