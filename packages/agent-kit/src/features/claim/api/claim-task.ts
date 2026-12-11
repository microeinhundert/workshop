import { Array, DateTime, Duration, Effect, Function, Option, Result } from 'effect';

import { abandonClaim, type Snapshot } from '#src/features/claim/api/claim-cleanup.ts';
import { type ClaimListing, readClaimComments } from '#src/features/claim/api/claim-comments.ts';
import { addLabel, deleteComment, postComment } from '#src/features/claim/api/issue-writes.ts';
import { previousStateOf, saveState } from '#src/features/claim/api/task-state.ts';
import { decideClaim, type Holding, holdingOf, isLive } from '#src/features/claim/lib/claim-decisions.ts';
import { blockerOf, isParked, lossReasonOf, parkedReason } from '#src/features/claim/lib/claim-refusals.ts';
import { type Claim, claimBody } from '#src/features/claim/model/claim-records.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { decodeIssue, hasLabel, type IssueComment, type IssueRef } from '#src/shared/model/github-issue-records.ts';
import { IN_PROGRESS_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * How long a run waits between posting its claim and listing the claims, so that a claim posted just before shows in
 * the listing (`tooling/models/Claim.tla` assumes a listing after this delay shows every claim of a lower id).
 */
export const SETTLE_DELAY = Duration.seconds(3);

/**
 * What a run reads after the settle delay: the claims and states, the clock and who holds the task.
 */
interface Listing {
  readonly holding: Option.Option<Holding>;
  readonly listing: ClaimListing;
  readonly now: DateTime.Utc;
  readonly wasParked: boolean;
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
 * Hands a task back to the agents where the owner took `ready-for-human` off a parked task and a claim won: the state
 * is no longer parked and holds no failures, written by the run that won.
 */
const handBack = Effect.fn('handBack')(function* (input: ClaimInput, listing: Listing) {
  yield* Option.match(Option.filter(previousStateOf(listing.listing), isParked), {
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
 * Decides on a claim from what was listed after the settle delay: a task that was parked meanwhile and a claim with a
 * live claim of another run below it lose, anything else wins.
 */
const decide = Effect.fn('decide')(function* (input: ClaimInput, posted: IssueComment, listing: Listing) {
  const isParkedMeanwhile = !listing.wasParked && Option.exists(previousStateOf(listing.listing), isParked);

  if (isParkedMeanwhile) {
    return yield* lose(input, posted, parkedReason(input));
  }

  const mayHold = decideClaim({
    claims: listing.listing.claims,
    mineId: posted.id,
    now: listing.now,
    run: input.run,
  });

  if (mayHold) {
    return yield* win(input, posted, listing);
  }

  return yield* lose(input, posted, lossReasonOf(input, input.run, listing.holding));
});

/**
 * What a run reads after the settle delay and decides on: the claims, judged at the later of its own clock and the time
 * GitHub gave the claim just posted, so that the clocks of a run and GitHub differ at most by what the margin allows.
 */
const settle = Effect.fn('settle')(function* (input: ClaimInput, posted: IssueComment, snapshot: Snapshot) {
  yield* Effect.sleep(SETTLE_DELAY);

  const listing = yield* readClaimComments(input.repository, input.issue);
  const clock = yield* DateTime.now;
  const now = DateTime.max(clock, posted.created_at);

  return yield* decide(input, posted, {
    holding: holdingOf(listing.claims, now),
    listing,
    now,
    wasParked: snapshot.wasParked,
  });
});

/**
 * What an issue is like before a claim posts anything: what stops the run from claiming it (none where it may), and the
 * snapshot a failed attempt is undone against.
 */
const readBefore = Effect.fn('readBefore')(function* (ref: IssueRef) {
  const gitHub = yield* GitHub;
  const issue = yield* gitHub.read(`repos/${ref.repository}/issues/${ref.issue}`, decodeIssue);
  const listing = yield* readClaimComments(ref.repository, ref.issue);

  const snapshot: Snapshot = {
    hadLabel: hasLabel(issue, IN_PROGRESS_LABEL),
    knownIds: Array.map(listing.claims, (claim) => {
      return claim.id;
    }),
    wasParked: Option.exists(previousStateOf(listing), isParked),
  };

  return {
    blocker: blockerOf(ref, issue),
    snapshot,
  };
});

/**
 * Posts a claim comment and decides on it.
 */
const postThenSettle = Effect.fn('postThenSettle')(function* (input: ClaimInput, snapshot: Snapshot) {
  const body = yield* claimBody({
    run: input.run,
    ttlMinutes: input.ttlMinutes,
  });

  const posted = yield* postComment(input, body);

  return yield* settle(input, posted, snapshot);
});

/**
 * Claims an issue for a run, or renews the run's claim. It fails with the reason, posting nothing, where the issue may
 * not be claimed (`blockerOf`); otherwise it posts a claim comment, waits {@link SETTLE_DELAY}, lists the claims and
 * decides. A win deletes the claims that expired, hands back a parked task, puts the label `in-progress` on the issue
 * and succeeds with the run and when it holds the task until; a loss deletes the claim just posted, only that one, and
 * fails with the reason (`lossReasonOf`, or that the task was parked meanwhile). Where the attempt ends in no answer (a
 * failed read or write, a post whose answer never came, an interruption: `Effect.onError` runs on all), the claims of
 * the run that were not there before are deleted and the label goes where it was not there before (`abandonClaim`).
 */
export const claimTask = Effect.fn('claimTask')(function* (input: ClaimInput) {
  const before = yield* readBefore(input);

  if (Option.isSome(before.blocker)) {
    return Result.fail(before.blocker.value);
  }

  return yield* postThenSettle(input, before.snapshot).pipe(
    Effect.onError(() => {
      return abandonClaim(input, input.run, before.snapshot).pipe(Effect.ignore);
    }),
  );
});
