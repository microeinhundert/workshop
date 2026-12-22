import { Clock, Console, Duration, Effect, type FileSystem, Function, Option, Path, pipe, type PlatformError, String } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { isAlive } from '#src/features/gate/api/gate-processes.ts';
import { openStore, pollInterval, readText, type RunFiles, runFilesIn } from '#src/features/gate/api/gate-store.ts';
import type { GateFailed } from '#src/features/gate/model/gate-failures.ts';
import { outcomeExitCode, outcomeOf } from '#src/features/gate/model/gate-outcome.ts';
import { requireSeconds } from '#src/features/gate/model/gate-request.ts';
import { pidOf, runIdOfRecord } from '#src/features/gate/model/gate-run-id.ts';
import { exitWith } from '#src/shared/lib/command-exit.ts';
import type { CommandExited } from '#src/shared/model/command-failures.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * The exit code of `gate await` when its limit passed while the run goes on, as `sysexits.h` names a temporary failure:
 * ask again.
 */
const STILL_RUNNING = 75;

/**
 * The exit code of `gate await` for a run that ended without a record, and of a record the kit did not write.
 */
const NO_RECORD = 125;

/**
 * The exit code of `gate await` for a run that was never started.
 */
const NO_RUN = 2;

/**
 * A run being awaited: its files, its runner's process id, and when (epoch milliseconds) the await gives up.
 */
interface AwaitedRun {
  readonly files: RunFiles;
  readonly limit: Duration.Duration;
  readonly pid: number;
  readonly until: number;
}

/**
 * Prints the last line of an await and ends with its exit code: success for 0, else `CommandExited`.
 */
const answer = Effect.fnUntraced(function* (line: string, exitCode: number, explanation: string) {
  yield* Console.log(`harness-kit gate: ${line}`);

  if (exitCode === 0) {
    return yield* Effect.void;
  }

  return yield* exitWith(exitCode, explanation);
});

/**
 * Answers with a run's record: its outcome and the outcome's exit code; 125 for a record the kit did not write.
 */
const answerRecord = (run: AwaitedRun, record: string) => {
  const line = String.trim(record);

  const exitCode = Option.match(outcomeOf(record), {
    onNone: Function.constant(NO_RECORD),
    onSome: outcomeExitCode,
  });

  return answer(line, exitCode, `The gate run ended: ${line}. Its output is in ${shownName(run.files.log)}.`);
};

/**
 * Answers for a run whose runner is dead and left no record: 125, naming its command's process group when that still
 * runs.
 */
const answerLost = Effect.fnUntraced(function* (run: AwaitedRun) {
  const groupText = yield* readText(run.files.group);
  const group = Option.flatMap(groupText, pidOf);
  const groupAlive = yield* isAlive(Option.none(), group);

  const line = Option.match(Option.filter(group, Function.constant(groupAlive)), {
    onNone: Function.constant('ended without a record'),
    onSome: (id) => {
      return `ended without a record, and its command still runs as process group ${id}`;
    },
  });

  return yield* answer(line, NO_RECORD, `The gate run ${line}: its runner was stopped before it wrote one. Run the gate again.`);
});

/**
 * Answers for a run whose runner is dead: with its record, read once more since the runner writes it just before it
 * ends, else as lost.
 */
const answerEnded = Effect.fnUntraced(function* (run: AwaitedRun) {
  const record = yield* readText(run.files.exit);

  return yield* Option.match(record, {
    onNone: () => {
      return answerLost(run);
    },
    onSome: (found) => {
      return answerRecord(run, found);
    },
  });
});

/**
 * Answers that the run goes on once the await's limit has passed, else sleeps until the next look: none to look again.
 */
const waitOrGiveUp = Effect.fnUntraced(function* (run: AwaitedRun) {
  const now = yield* Clock.currentTimeMillis;

  if (now >= run.until) {
    return yield* answer(`still running after ${Duration.toSeconds(run.limit)}s`, STILL_RUNNING, 'The gate run goes on: await it again with the same record.');
  }

  const poll = yield* pollInterval;

  return yield* Effect.sleep(Duration.min(poll, Duration.millis(run.until - now)));
});

/**
 * Looks at the run until it has a record, its runner is gone or the await's limit passes.
 */
const watch = Effect.fnUntraced(function* (run: AwaitedRun): Effect.fn.Return<void, CommandExited | GateFailed | PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem> {
  const record = yield* readText(run.files.exit);

  if (Option.isSome(record)) {
    return yield* answerRecord(run, record.value);
  }

  if (!(yield* isAlive(Option.some(run.pid), Option.none()))) {
    return yield* answerEnded(run);
  }

  yield* waitOrGiveUp(run);

  return yield* watch(run);
});

/**
 * The failure for a target that names no run that was started.
 */
const noRun = (target: string) => {
  return exitWith(NO_RUN, `harness-kit gate: no run started as ${shownName(target)}. Pass the record path or run id a \`gate run\` printed.`);
};

/**
 * The files of the run a target names: a record's path (any text with a `/`), or a run id as a `queued behind` line
 * names it, with or without `.exit`, in the gate store.
 */
const filesOf = Effect.fnUntraced(function* (target: string) {
  const path = yield* Path.Path;
  const isPath = pipe(target, String.includes('/'));
  const record = path.resolve(target);
  const runs = isPath ? path.dirname(record) : (yield* openStore()).runs;

  const runId = yield* Effect.fromOption(runIdOfRecord(isPath ? path.basename(record) : target)).pipe(
    Effect.catch(() => {
      return noRun(target);
    }),
  );

  return runFilesIn(path, runs, runId);
});

/**
 * `gate await`: waits up to the limit for the run a record or run id names and answers as the run ended (its record's
 * line and exit code), 75 while the run goes on, and 125 when it ended without a record, naming its command's process
 * group when that still runs. A run that was never started fails with 2. Awaiting again never changes the run.
 */
const awaitRun = Effect.fn('awaitRun')(function* (target: string, limit: Duration.Duration) {
  const files = yield* filesOf(target);
  const pidText = yield* readText(files.pid);

  const pid = yield* Effect.fromOption(Option.flatMap(pidText, pidOf)).pipe(
    Effect.catch(() => {
      return noRun(target);
    }),
  );

  const now = yield* Clock.currentTimeMillis;

  return yield* watch({
    files,
    limit,
    pid,
    until: now + Duration.toMillis(limit),
  });
});

/**
 * The limit of an await when `--for` gives none: 540 seconds, so an await ends inside one tool call's budget.
 */
const DEFAULT_AWAIT_LIMIT = '540';

/**
 * `gate await` as it was called: checks `--for` (exit 2 for anything but a whole number of seconds above 0) and awaits
 * the run.
 */
export const awaitGateCall = Effect.fn('awaitGateCall')(function* (target: string, limit: Option.Option<string>) {
  const seconds = yield* Effect.fromResult(requireSeconds('--for', Option.getOrElse(limit, Function.constant(DEFAULT_AWAIT_LIMIT))));

  return yield* awaitRun(target, seconds);
});
