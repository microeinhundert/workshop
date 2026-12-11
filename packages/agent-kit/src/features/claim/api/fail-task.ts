import { Array, DateTime, Duration, Effect, Option, Result } from 'effect';

import { addLabel, assignUser, removeLabel } from '#src/features/claim/api/issue-writes.ts';
import { deleteClaims } from '#src/features/claim/api/release-claim.ts';
import { previousStateOf, readIssue, readTask, requireHolding, saveState, type TaskReading } from '#src/features/claim/api/task-state.ts';
import { hasFailedEnough, holdingOf } from '#src/features/claim/lib/claim-decisions.ts';
import type { Claim, Failure, State } from '#src/features/claim/model/claim-records.ts';
import { hasLabel, type Issue, type IssueRef } from '#src/shared/model/github-issue-records.ts';
import { IN_PROGRESS_LABEL, READY_FOR_HUMAN_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * What parking a task needs: the owner to hand it to and the claims of the run to give up.
 */
interface Parking {
  readonly claims: readonly Claim[];
  readonly owner: string;
  readonly run: string;
}

/**
 * How long after a failure was written the same call counts as its retry: the same text later is a new failure.
 */
const RETRY_WINDOW = Duration.minutes(10);

/**
 * Whether the state's last failure is the same attempt: the same run, trying the same, written within the retry window
 * (an earlier call wrote it, and its answer never came).
 */
const isRepeat = (state: State, failure: Failure) => {
  return Option.exists(Array.last(state.failures), (last) => {
    if (last.run !== failure.run || last.tried !== failure.tried) {
      return false;
    }

    return DateTime.isLessThanOrEqualTo(failure.at, DateTime.addDuration(last.at, RETRY_WINDOW));
  });
};

/**
 * The state of a task after a failed attempt of a run: the failure appended, the task parked where it has failed
 * enough.
 */
const afterFailure = (previous: Option.Option<State>, failure: Failure) => {
  const base: State = Option.getOrElse(previous, () => {
    return {
      failures: [],
      updatedAt: failure.at,
      updatedBy: failure.run,
    };
  });

  const failures = isRepeat(base, failure) ? base.failures : Array.append(base.failures, failure);

  const state: State = {
    ...base,
    failures,
    updatedAt: failure.at,
    updatedBy: failure.run,
  };

  return state;
};

/**
 * Finishes handing a task to the owner, after the label `ready-for-human` is on (it is the one truth of the parking)
 * and the second failure is in the state: the label `in-progress` goes off, the owner is assigned and the run's claims
 * are deleted, last, so that a run that crashed before it still holds the task and can call `fail` again.
 */
const finishParking = Effect.fn('finishParking')(function* (ref: IssueRef, parking: Parking) {
  yield* removeLabel(ref, IN_PROGRESS_LABEL);
  yield* assignUser(ref, parking.owner);

  yield* deleteClaims(
    ref,
    parking.run,
    Array.filter(parking.claims, (claim) => {
      return claim.run === parking.run;
    }),
  );
});

/**
 * Whether the last failure of the state is the run's.
 */
const isLastFailureBy = (state: State, run: string) => {
  return Option.exists(Array.last(state.failures), (failure) => {
    return failure.run === run;
  });
};

/**
 * What recording a failure comes to.
 */
type Recorded = 'parked' | 'recorded';

/**
 * What recording a failed attempt needs: the run, what it tried and what it read of the issue.
 */
interface Attempt {
  readonly reading: TaskReading;
  readonly run: string;
  readonly tried: string;
}

/**
 * Appends a failed attempt of a run that holds the task to the state and, where the state then holds two failures,
 * parks the task: the label `ready-for-human` first, then the state, then the rest (`finishParking`). `recorded` or
 * `parked`.
 */
const record = Effect.fn('record')(function* (ref: IssueRef, attempt: Attempt) {
  const state = afterFailure(previousStateOf(attempt.reading.listing), {
    at: attempt.reading.now,
    run: attempt.run,
    tried: attempt.tried,
  });

  const isParking = hasFailedEnough(state);

  if (isParking) {
    yield* addLabel(ref, READY_FOR_HUMAN_LABEL);
  }

  yield* saveState(ref, attempt.reading.listing, state);

  if (!isParking) {
    return Result.succeed<Recorded>('recorded');
  }

  yield* finishParking(ref, {
    claims: attempt.reading.listing.claims,
    owner: attempt.reading.listing.owner,
    run: attempt.run,
  });

  return Result.succeed<Recorded>('parked');
});

/**
 * Does the steps of parking again for a task that is parked (it carries `ready-for-human` and its state holds the
 * failures): for the run that holds the task, and for the run of the last failure although its claims are gone, where
 * no other run holds it; any other run is refused as it would be before.
 */
const parkAgain = Effect.fn('parkAgain')(function* (ref: IssueRef, run: string, reading: TaskReading) {
  const held = requireHolding(ref, run, reading);

  const wroteLast = Option.exists(previousStateOf(reading.listing), (state) => {
    return isLastFailureBy(state, run);
  });

  const holder = holdingOf(reading.listing.claims, reading.now);

  const isHeldByOther = Option.exists(holder, (holding) => {
    return holding.run !== run;
  });

  if (Result.isFailure(held) && (!wroteLast || isHeldByOther)) {
    return Result.fail(held.failure);
  }

  yield* addLabel(ref, READY_FOR_HUMAN_LABEL);

  yield* finishParking(ref, {
    claims: reading.listing.claims,
    owner: reading.listing.owner,
    run,
  });

  return Result.succeed<Recorded>('parked');
});

/**
 * Whether a task is parked for the owner: it carries `ready-for-human` and its state holds the failures that parked it.
 * The label is the one truth; the state's own `parked` flag is never read.
 */
const isParkedFor = (issue: Issue, previous: Option.Option<State>) => {
  return hasLabel(issue, READY_FOR_HUMAN_LABEL) && Option.exists(previous, hasFailedEnough);
};

/**
 * Records a failed attempt of the run that holds the task: fails with the reason where the run may not write; otherwise
 * appends the failure to the state and, where the state then holds two failures, parks the task: the label
 * `ready-for-human` goes on first, then the state is saved, then the label `in-progress` goes off, the owner is
 * assigned and the run's claims are deleted (`finishParking`). Succeeds with `recorded` or `parked`. Where the task is
 * parked already (the label is on and the state holds the failures), it appends nothing and does the steps again, which
 * an earlier call may have left unfinished; with the label off, the owner handed the task back and a run that no longer
 * holds it is refused. A failure the state holds already (same run, same text) is not appended again.
 */
export const failTask = Effect.fn('failTask')(function* (ref: IssueRef, run: string, tried: string) {
  const reading = yield* readTask(ref);
  const issue = yield* readIssue(ref);

  if (isParkedFor(issue, previousStateOf(reading.listing))) {
    return yield* parkAgain(ref, run, reading);
  }

  return yield* Result.match(requireHolding(ref, run, reading), {
    onFailure: (reason) => {
      return Effect.succeed(Result.fail(reason));
    },
    onSuccess: (allowed) => {
      return record(ref, {
        reading: allowed,
        run,
        tried,
      });
    },
  });
});
