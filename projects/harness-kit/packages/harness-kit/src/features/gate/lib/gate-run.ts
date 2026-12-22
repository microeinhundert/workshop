import { writeFileAtomic } from '@microeinhundert/effect-kit';
import { Cause, Clock, Console, DateTime, Duration, Effect, Function, Number, Option, Path } from 'effect';

import { runCommand, runnerPid } from '#src/features/gate/api/gate-processes.ts';
import { type GateStore, lockOf, openStore, pollInterval, type RunFiles, runFilesIn } from '#src/features/gate/api/gate-store.ts';
import { withLock } from '#src/features/gate/lib/gate-lock.ts';
import { sweepRuns } from '#src/features/gate/lib/gate-sweep.ts';
import { GateOutcome, outcomeExitCode, outcomeText } from '#src/features/gate/model/gate-outcome.ts';
import { type GateCall, type GateRequest, requireGateRequest } from '#src/features/gate/model/gate-request.ts';
import { type RunId, runIdOf } from '#src/features/gate/model/gate-run-id.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { sweepWithinDeadline } from '#src/shared/lib/bounded-sweep.ts';
import { exitWith, interruptWith } from '#src/shared/lib/command-exit.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * A started run: what was asked, the store and the run's id and files, and when (epoch milliseconds) its time is up.
 */
interface StartedRun {
  readonly deadline: number;
  readonly files: RunFiles;
  readonly request: GateRequest;
  readonly runId: RunId;
  readonly store: GateStore;
}

/**
 * The signal a stopped runner reports: Node's runtime interrupts the program alike for `SIGINT` and `SIGTERM`, so a
 * stop is recorded as the `SIGTERM` that stops a process.
 */
const STOP_SIGNAL = 15;

/**
 * Prints a line of the run's progress, prefixed with the gate's name.
 */
const say = (run: StartedRun, text: string) => {
  return Console.log(`harness-kit gate: ${run.request.name} ${text}`);
};

/**
 * Runs the command under the rest of the time limit; one that outlasts it is stopped with its whole group.
 */
const runUntilDeadline = Effect.fnUntraced(function* (run: StartedRun) {
  const now = yield* Clock.currentTimeMillis;

  yield* say(run, 'started');

  const ended = yield* runCommand(run.request.command, run.files, run.request.cwd).pipe(Effect.timeoutOption(Duration.millis(Number.max(0, run.deadline - now))));

  return Option.getOrElse(
    ended,
    Function.constant(
      GateOutcome.TimedOut({
        queued: false,
      }),
    ),
  );
});

/**
 * The repository root whose lock an exclusive run takes: the toplevel of the working copy the run's folder lies in,
 * else that folder.
 */
const lockRoot = Effect.fnUntraced(function* (cwd: string) {
  const checkout = yield* findCheckout(cwd);

  return Option.match(checkout, {
    onNone: Function.constant(cwd),
    onSome: (found) => {
      return found.root;
    },
  });
});

/**
 * Runs the command once the run holds the lock of its repository root, and releases the lock after; a run whose time is
 * up while it waits ends `timeout (queued)` without running.
 */
const runExclusive = Effect.fnUntraced(function* (run: StartedRun) {
  const root = yield* lockRoot(run.request.cwd);
  const lock = yield* lockOf(run.store, root);
  const poll = yield* pollInterval;

  const ran = yield* withLock(
    {
      deadline: run.deadline,
      lock,
      onQueued: (holder) => {
        return say(run, `queued behind ${holder}`);
      },
      poll,
      runId: run.runId,
      store: run.store,
    },
    runUntilDeadline(run),
  );

  return Option.getOrElse(
    ran,
    Function.constant(
      GateOutcome.TimedOut({
        queued: true,
      }),
    ),
  );
});

/**
 * Runs the command, alone in its repository when the run is exclusive; a stop of the runner (an interruption) stops it
 * and ends the run `stopped (signal 15)`.
 */
const outcomeOfRun = (restore: <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => Effect.Effect<Value, Failure, Requirements>, run: StartedRun) => {
  const work = run.request.exclusive ? runExclusive(run) : runUntilDeadline(run);

  return restore(work).pipe(
    Effect.matchCauseEffect({
      onFailure: (cause) => {
        if (Cause.hasInterruptsOnly(cause)) {
          return Effect.succeed(
            GateOutcome.Stopped({
              signal: STOP_SIGNAL,
            }),
          );
        }

        return Effect.failCause(cause);
      },
      onSuccess: Effect.succeed,
    }),
  );
};

/**
 * Writes the run's finish record, prints its outcome and ends with the outcome's exit code: success for `exited 0`, an
 * interruption with the code for a stopped run (the program was interrupted), else `CommandExited` with the code.
 */
const finish = Effect.fnUntraced(function* (run: StartedRun, outcome: GateOutcome) {
  const text = outcomeText(outcome);
  const exitCode = outcomeExitCode(outcome);

  yield* writeFileAtomic(run.files.exit, `${text}\n`);
  yield* say(run, text);

  if (exitCode === 0) {
    return yield* Effect.void;
  }

  if (GateOutcome.$is('Stopped')(outcome)) {
    return yield* interruptWith(exitCode);
  }

  return yield* exitWith(exitCode, `The gate ${run.request.name} did not pass: ${text}. Its output is in ${shownName(run.files.log)}.`);
});

/**
 * Sweeps the finished runs nothing wrote for two weeks out of the store (`sweepRuns`) as housekeeping
 * (`sweepWithinDeadline`): a sweep that fails, dies or runs out of time is logged at the debug level
 * (`gate_runs_swept`) and dropped, so it never stops a run nor holds one up.
 */
const sweepDropped = (store: GateStore) => {
  return sweepWithinDeadline(Effect.logDebug('gate_runs_swept'), sweepRuns(store));
};

/**
 * Starts the run: its id from the gate's name, the time and the runner's process id, its process id file written at
 * once, and its first line, which names the log and the record before the run queues or starts. Before that it sweeps
 * the store ({@link sweepDropped}).
 */
const startRun = Effect.fnUntraced(function* (request: GateRequest) {
  const path = yield* Path.Path;
  const store = yield* Effect.tap(openStore(), sweepDropped);
  const pid = yield* runnerPid();
  const now = yield* DateTime.now;
  const runId = runIdOf(request.name, now, pid);
  const files = runFilesIn(path, store.runs, runId);

  yield* writeFileAtomic(files.pid, `${pid}\n`);
  yield* Console.log(`harness-kit gate: ${request.name} · log ${shownName(files.log)} · record ${shownName(files.exit)}`);

  const run: StartedRun = {
    deadline: DateTime.toEpochMillis(now) + Duration.toMillis(request.timeout),
    files,
    request,
    runId,
    store,
  };

  return run;
});

/**
 * `gate run`: runs a gate's command under its time limit, alone in its repository root when exclusive, and leaves a
 * one-line finish record (`exited N`, `died (signal N)`, `stopped (signal N)`, `timeout`, `timeout (queued)`); ends
 * with the outcome's exit code (N, 128+N, 124). A stop of the runner is handled to the end: the command is stopped and
 * the record written before the program ends.
 */
export const runGate = Effect.fn('runGate')(function* (request: GateRequest) {
  return yield* Effect.uninterruptibleMask((restore) => {
    return Effect.gen(function* () {
      const run = yield* startRun(request);
      const outcome = yield* outcomeOfRun(restore, run);

      return yield* finish(run, outcome);
    });
  });
});

/**
 * `gate run` as it was called, in the program's working folder: checks the call (exit 2 for a bad name, time limit or
 * missing command) and runs the gate.
 */
export const runGateCall = Effect.fn('runGateCall')(function* (call: GateCall) {
  const path = yield* Path.Path;
  const request = yield* Effect.fromResult(requireGateRequest(call, path.resolve('.')));

  return yield* runGate(request);
});
