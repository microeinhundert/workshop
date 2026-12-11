import { Array, DateTime, Duration, Effect, Option, Result } from 'effect';

import { type ClaimListing, readClaimComments } from '#src/features/claim/api/claim-comments.ts';
import { deleteComment, editComment, postComment } from '#src/features/claim/api/issue-writes.ts';
import { type Holding, holdingOf, judgedAt, mayWrite, WRITE_MARGIN } from '#src/features/claim/lib/claim-decisions.ts';
import { type State, stateBody } from '#src/features/claim/model/claim-records.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { decodeIssue, type IssueRef } from '#src/shared/model/github-issue-records.ts';

/**
 * The state comments of an issue, the lowest id first.
 */
interface StateListing {
  readonly states: readonly {
    readonly id: number;
    readonly state: State;
  }[];
}

/**
 * Why a run may not write the state of an issue that it holds not at all, or for less than the margin.
 */
const refusalText = (ref: IssueRef, run: string, holding: Option.Option<Holding>) => {
  return Option.match(holding, {
    onNone: () => {
      return `Run ${run} does not hold issue #${ref.issue}: no claim is live.`;
    },
    onSome: (held) => {
      if (held.run !== run) {
        return `Run ${held.run} holds issue #${ref.issue} until ${DateTime.formatIso(held.until)}, not run ${run}.`;
      }

      return `Run ${run} holds issue #${ref.issue} only until ${DateTime.formatIso(held.until)}, within ${Duration.toMinutes(WRITE_MARGIN)} minutes of now: claim it again first.`;
    },
  });
};

/**
 * What a run reads of an issue before it writes the state: the claims and comments and the clock.
 */
export interface TaskReading {
  readonly listing: ClaimListing;
  readonly now: DateTime.Utc;
}

/**
 * Reads the claims and the state of an issue, and the clock: the later of the process's and the creation time of the
 * latest claim listed, so that a clock behind GitHub's never reads a time before a claim that is there.
 */
export const readTask = Effect.fn('readTask')(function* (ref: IssueRef) {
  const listing = yield* readClaimComments(ref.repository, ref.issue);
  const clock = yield* DateTime.now;

  const reading: TaskReading = {
    listing,
    now: judgedAt(clock, listing.claims),
  };

  return reading;
});

/**
 * Reads the issue itself: its labels and state.
 */
export const readIssue = Effect.fn('readIssue')((ref: IssueRef) => {
  return GitHub.use((gitHub) => {
    return gitHub.read(`repos/${ref.repository}/issues/${ref.issue}`, decodeIssue);
  });
});

/**
 * Whether the run may write the state now, given what it read: the reading where it may, otherwise the reason it may
 * not.
 */
export const requireHolding = (ref: IssueRef, run: string, reading: TaskReading) => {
  const mayHold = mayWrite({
    claims: reading.listing.claims,
    margin: WRITE_MARGIN,
    now: reading.now,
    run,
  });

  if (mayHold) {
    return Result.succeed(reading);
  }

  return Result.fail(refusalText(ref, run, holdingOf(reading.listing.claims, reading.now)));
};

/**
 * Reads the claims and the state of an issue and whether the run may write the state now: the listing and the clock
 * where it may, otherwise the reason it may not.
 */
export const readHeldTask = Effect.fn('readHeldTask')(function* (ref: IssueRef, run: string) {
  const reading = yield* readTask(ref);

  return requireHolding(ref, run, reading);
});

/**
 * The state comment of an issue as it stands: the state of its lowest id, none where there is none.
 */
export const previousStateOf = (listing: StateListing) => {
  return Option.map(Array.head(listing.states), (entry) => {
    return entry.state;
  });
};

/**
 * Writes the state of an issue into its one state comment: edits the one of the lowest id, posts a comment only where
 * there is none, and deletes any other state comment.
 */
export const saveState = Effect.fn('saveState')(function* (ref: IssueRef, listing: StateListing, state: State) {
  const body = yield* stateBody(state);

  yield* Option.match(Array.head(listing.states), {
    onNone: () => {
      return Effect.asVoid(postComment(ref, body));
    },
    onSome: (first) => {
      return editComment(ref.repository, first.id, body);
    },
  });

  yield* Effect.forEach(
    Array.drop(listing.states, 1),
    (duplicate) => {
      return deleteComment(ref.repository, duplicate.id);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
