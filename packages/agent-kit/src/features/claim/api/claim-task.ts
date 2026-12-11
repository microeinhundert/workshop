import { Array, DateTime, Duration, Effect, Exit, Function, Option, Random, Result } from 'effect';

import { cleanUp, type Posted, type Snapshot } from '#src/features/claim/api/claim-cleanup.ts';
import { type ClaimListing, readClaimComments } from '#src/features/claim/api/claim-comments.ts';
import { addLabel, deleteComment, postComment } from '#src/features/claim/api/issue-writes.ts';
import { previousStateOf, readIssue, saveState } from '#src/features/claim/api/task-state.ts';
import { decideClaim, hasFailedEnough, type Holding, holdingOf, holdUntil, isLive, judgedAt, mayWrite, WRITE_MARGIN } from '#src/features/claim/lib/claim-decisions.ts';
import { blockerOf, handBackTooShortReason, lossReasonOf } from '#src/features/claim/lib/claim-refusals.ts';
import { type Claim, claimBody } from '#src/features/claim/model/claim-records.ts';
import { hasLabel, type Issue, type IssueComment, type IssueRef } from '#src/shared/model/github-issue-records.ts';
import { IN_PROGRESS_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * How long a run waits between posting its claim and listing the claims, so that a claim posted just before shows in
 * the listing (`tooling/models/Claim.tla` assumes a listing after this delay shows every claim of a lower id).
 */
export const SETTLE_DELAY = Duration.seconds(3);

/**
 * What a run reads after the settle delay: the issue, the claims and states, the clock and who holds the task.
 */
interface Listing {
  readonly holding: Option.Option<Holding>;
  readonly issue: Issue;
  readonly listing: ClaimListing;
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
const lose = Effect.fn('lose')(function* (input: ClaimInput, posted: IssueComment, reason: string) {
  yield* deleteComment(input.repository, posted.id);

  return Result.fail(reason);
});

/**
 * Whether the task was parked and is handed back with this claim: the state holds as many failures as parked it, and
 * the label `ready-for-human` is off (the second read of the issue proved it).
 */
const isHandedBack = (listing: Listing) => {
  return Option.exists(previousStateOf(listing.listing), hasFailedEnough);
};

/**
 * Why a claim that was posted may not hold the task, none where it may: the issue may not be claimed any more (a label,
 * closed), a live claim of another run lies below it, or the task is handed back and the claim leaves no time to write
 * the state that clears its failures.
 */
const refusalAfterSettle = (input: ClaimInput, posted: IssueComment, listing: Listing) => {
  const blocker = blockerOf(input, listing.issue);

  const mayHold = decideClaim({
    claims: listing.listing.claims,
    mineId: posted.id,
    now: listing.now,
    run: input.run,
  });

  const mayWriteState = mayWrite({
    claims: listing.listing.claims,
    margin: WRITE_MARGIN,
    now: listing.now,
    run: input.run,
  });

  return Option.orElse(blocker, () => {
    if (!mayHold) {
      return Option.some(lossReasonOf(input, input.run, listing.holding));
    }

    if (isHandedBack(listing) && !mayWriteState) {
      return Option.some(handBackTooShortReason(input, Duration.minutes(input.ttlMinutes)));
    }

    return Option.none<string>();
  });
};

/**
 * Hands a parked task back where the owner took `ready-for-human` off and a claim won: the state holds no failures any
 * more, written by the run that won.
 */
const handBack = Effect.fn('handBack')(function* (input: ClaimInput, listing: Listing) {
  yield* Option.match(Option.filter(previousStateOf(listing.listing), hasFailedEnough), {
    onNone: Function.constant(Effect.void),
    onSome: (parked) => {
      return saveState(input, listing.listing, {
        ...parked,
        failures: [],
        parked: false,
        updatedAt: listing.now,
        updatedBy: input.run,
      });
    },
  });
});

/**
 * What a run that won learns: that it holds the task until the end of its claims. The claims that expired go, a parked
 * task is handed back, and the label `in-progress` goes on the issue last, so that a failure before it leaves no label.
 */
const win = Effect.fn('win')(function* (input: ClaimInput, posted: IssueComment, listing: Listing) {
  yield* sweepExpired(input.repository, listing.listing.claims, listing.now);
  yield* handBack(input, listing);
  yield* addLabel(input, IN_PROGRESS_LABEL);

  const until = holdUntil(
    {
      claims: listing.listing.claims,
      now: listing.now,
    },
    {
      createdAt: posted.created_at,
      id: posted.id,
      run: input.run,
      ttlMinutes: input.ttlMinutes,
    },
  );

  return Result.succeed({
    run: input.run,
    until,
  });
});

/**
 * What a run reads after the settle delay and decides on: the claims, judged at the later of the process's clock, the
 * latest claim listed and the time GitHub gave the claim just posted, and the issue read afresh, since a label may have
 * come on while it waited.
 */
const readSettled = Effect.fn('readSettled')(function* (input: ClaimInput, posted: IssueComment) {
  yield* Effect.sleep(SETTLE_DELAY);

  const listing = yield* readClaimComments(input.repository, input.issue);
  const issue = yield* readIssue(input);
  const clock = yield* DateTime.now;
  const now = DateTime.max(judgedAt(clock, listing.claims), posted.created_at);

  const read: Listing = {
    holding: holdingOf(listing.claims, now),
    issue,
    listing,
    now,
  };

  return read;
});

/**
 * Waits, reads and decides: a win or the reason for a refusal, which deletes the claim just posted.
 */
const settle = Effect.fn('settle')(function* (input: ClaimInput, posted: IssueComment) {
  const read = yield* readSettled(input, posted);
  const reason = refusalAfterSettle(input, posted, read);

  return yield* Option.match(reason, {
    onNone: () => {
      return win(input, posted, read);
    },
    onSome: (refused) => {
      return lose(input, posted, refused);
    },
  });
});

/**
 * What an issue is like before a claim posts anything: what stops the run from claiming it (none where it may), and the
 * snapshot a failed attempt is undone against.
 */
const readBefore = Effect.fn('readBefore')(function* (ref: IssueRef) {
  const issue = yield* readIssue(ref);

  const snapshot: Snapshot = {
    hadLabel: hasLabel(issue, IN_PROGRESS_LABEL),
  };

  return {
    blocker: blockerOf(ref, issue),
    snapshot,
  };
});

/**
 * A random id for one invocation of `claim`, from the `Random` service so that a test can fix it.
 */
const newAttempt = Effect.map(
  Effect.all([Random.nextInt, Random.nextInt], {
    concurrency: 1,
  }),
  ([high, low]) => {
    return `${high.toString(36)}-${low.toString(36)}`;
  },
);

/**
 * Cleans up what the attempt posted where a step ends in no answer: a failure, or an interruption.
 */
const onNoAnswer = (input: ClaimInput, snapshot: Snapshot, posted: Posted) => {
  return <Answer, Failure, Requirements>(attempt: Effect.Effect<Answer, Failure, Requirements>) => {
    return Effect.onError(attempt, () => {
      return cleanUp(input, posted, snapshot);
    });
  };
};

/**
 * How an attempt that posted a claim ended: its id, how the settle exited and the id of the comment it posted.
 */
interface Ended {
  readonly attempt: string;
  readonly exit: Exit.Exit<unknown, unknown>;
  readonly postedId: number;
}

/**
 * What an attempt that posted a claim does when it is over: nothing where it ended in an answer, otherwise it cleans
 * up, deleting the comment it posted by its id.
 */
const releaseAttempt = (input: ClaimInput, snapshot: Snapshot, ended: Ended) => {
  if (Exit.isSuccess(ended.exit)) {
    return Effect.void;
  }

  return cleanUp(
    input,
    {
      attempt: ended.attempt,
      commentId: Option.some(ended.postedId),
    },
    snapshot,
  );
};

/**
 * Posts a claim comment and decides on it. A failed post whose answer never came cleans up by the attempt's id; once
 * the post's answer is there, its comment id is bound by `acquireUseRelease`, which no interruption can slip between,
 * so that a failed or interrupted settle deletes that comment by its id (`cleanUp`). Only what this attempt posted
 * goes.
 */
const postThenSettle = Effect.fn('postThenSettle')(function* (input: ClaimInput, snapshot: Snapshot) {
  const attempt = yield* newAttempt;

  const body = yield* claimBody({
    attempt,
    run: input.run,
    ttlMinutes: input.ttlMinutes,
  });

  return yield* Effect.acquireUseRelease(
    postComment(input, body).pipe(
      onNoAnswer(input, snapshot, {
        attempt,
        commentId: Option.none(),
      }),
    ),
    (posted) => {
      return settle(input, posted);
    },
    (posted, exit) => {
      return releaseAttempt(input, snapshot, {
        attempt,
        exit,
        postedId: posted.id,
      });
    },
  );
});

/**
 * Claims an issue for a run, or renews the run's claim. It fails with the reason, posting nothing, where the issue may
 * not be claimed (`blockerOf`); otherwise it posts a claim comment, waits {@link SETTLE_DELAY}, lists the claims, reads
 * the issue again and decides: the same reasons refuse it after the wait, as does a live claim of another run below it.
 * A win deletes the claims that expired, hands back a parked task, puts the label `in-progress` on the issue and
 * succeeds with the run and when it holds the task until; a refusal deletes the claim just posted, only that one, and
 * fails with the reason. Where the attempt ends in no answer (a failed read or write, a post whose answer never came,
 * an interruption: `Effect.onError` runs on all), only the claims this attempt posted are deleted and the label goes
 * where it was not there before (`cleanUp`).
 */
export const claimTask = Effect.fn('claimTask')(function* (input: ClaimInput) {
  const before = yield* readBefore(input);

  if (Option.isSome(before.blocker)) {
    return Result.fail(before.blocker.value);
  }

  return yield* postThenSettle(input, before.snapshot);
});
