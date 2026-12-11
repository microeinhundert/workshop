import { Array, Effect, Option, Result } from 'effect';

import { addLabel, assignUser, removeLabel } from '#src/features/claim/api/issue-writes.ts';
import { deleteClaims } from '#src/features/claim/api/release-claim.ts';
import { previousStateOf, readTask, requireHolding, saveState, type TaskReading } from '#src/features/claim/api/task-state.ts';
import { holdingOf } from '#src/features/claim/lib/claim-decisions.ts';
import { isParked } from '#src/features/claim/lib/claim-refusals.ts';
import type { Claim, Failure, State } from '#src/features/claim/model/claim-records.ts';
import type { IssueRef } from '#src/shared/model/github-issue-records.ts';
import { IN_PROGRESS_LABEL, READY_FOR_HUMAN_LABEL } from '#src/shared/model/task-labels.ts';

/**
 * How many failed attempts park a task for the owner.
 */
const PARKING_FAILURES = 2;

/**
 * What parking a task needs: the owner to hand it to and the claims of the run to give up.
 */
interface Parking {
  readonly claims: readonly Claim[];
  readonly owner: string;
  readonly run: string;
}

/**
 * Whether the state's last failure is the same attempt: the same run, trying the same: an earlier call wrote it, and
 * its answer never came.
 */
const isRepeat = (state: State, failure: Failure) => {
  return Option.exists(Array.last(state.failures), (last) => {
    return last.run === failure.run && last.tried === failure.tried;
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
      parked: false,
      updatedAt: failure.at,
      updatedBy: failure.run,
    };
  });

  const failures = isRepeat(base, failure) ? base.failures : Array.append(base.failures, failure);

  const state: State = {
    ...base,
    failures,
    parked: base.parked || failures.length >= PARKING_FAILURES,
    updatedAt: failure.at,
    updatedBy: failure.run,
  };

  return state;
};

/**
 * Hands a task to the owner: the label `in-progress` goes off, `ready-for-human` goes on, the owner is assigned and the
 * run's claims are deleted.
 */
const park = Effect.fn('park')(function* (ref: IssueRef, parking: Parking) {
  yield* removeLabel(ref, IN_PROGRESS_LABEL);
  yield* addLabel(ref, READY_FOR_HUMAN_LABEL);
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
 * parks the task: `recorded` or `parked`.
 */
const record = Effect.fn('record')(function* (ref: IssueRef, attempt: Attempt) {
  const state = afterFailure(previousStateOf(attempt.reading.listing), {
    at: attempt.reading.now,
    run: attempt.run,
    tried: attempt.tried,
  });

  yield* saveState(ref, attempt.reading.listing, state);

  if (!state.parked) {
    return Result.succeed<Recorded>('recorded');
  }

  yield* park(ref, {
    claims: attempt.reading.listing.claims,
    owner: attempt.reading.listing.owner,
    run: attempt.run,
  });

  return Result.succeed<Recorded>('parked');
});

/**
 * Does the steps of parking again for a task that is parked already: for the run that holds the task, and for the run
 * of the last failure although its claims are gone; any other run is refused as it would be before.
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

  yield* park(ref, {
    claims: reading.listing.claims,
    owner: reading.listing.owner,
    run,
  });

  return Result.succeed<Recorded>('parked');
});

/**
 * Records a failed attempt of the run that holds the task: fails with the reason where the run may not write; otherwise
 * appends the failure to the state and, where the state then holds two failures, parks the task (`park`). Succeeds with
 * `recorded` or `parked`. Where the state is parked already, it appends nothing and does the steps of parking again,
 * which an earlier call may have left unfinished (`park` deletes the claims last): it does so for the run that holds
 * the task, and for the run of the last failure where no other run holds the task (its claims are gone). A failure
 * the state holds already (same run, same text) is not appended again.
 */
export const failTask = Effect.fn('failTask')(function* (ref: IssueRef, run: string, tried: string) {
  const reading = yield* readTask(ref);
  const previous = previousStateOf(reading.listing);

  if (Option.exists(previous, isParked)) {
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
