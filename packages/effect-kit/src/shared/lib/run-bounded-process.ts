// @node-only: runs or signals a child process, which only Node can.

import { Duration, Effect, Match } from 'effect';
import type { ChildProcess } from 'effect/process';

import { type ProcessLost, type ProcessNotStarted, type ProcessSignalled, ProcessTimedOut, ProcessUnfinished } from '#src/shared/lib/process-failures.ts';
import { type ProcessReading, runProcessStaged } from '#src/shared/lib/run-process.ts';

/**
 * How long a process that is being stopped gets to end after `SIGTERM` before it is killed, for a command that has no
 * reason to differ. It goes in the command's own `forceKillAfter` (`house/require-child-process-force-kill` asks for
 * the option on every command), which is where the spawner reads it.
 */
export const PROCESS_GRACE = Duration.seconds(1);

/**
 * How long a process that is being stopped gets to end after `SIGTERM` before it is killed, for a command whose stop
 * must not cut off work it has begun: a push, a publish, a lockfile or a version bump, a tool that flushes files (an
 * encoder, a test runner's report) or a dev server that closes its files. A killed git leaves its lock file behind and
 * a killed writer a half-written file, so these get five seconds where a read has {@link PROCESS_GRACE}. It goes in the
 * command's own `forceKillAfter`, like `PROCESS_GRACE`; `house/require-process-grace-constant` accepts only these two.
 */
export const WRITE_GRACE = Duration.seconds(5);

/**
 * The words of a failure that ended the process before its deadline, which `ProcessUnfinished.message` carries.
 */
const wordsOf = (reason: ProcessLost | ProcessNotStarted | ProcessSignalled) => {
  return Match.value(reason).pipe(
    Match.tag('ProcessLost', ({ message }) => {
      return `was lost: ${message}`;
    }),
    Match.tag('ProcessNotStarted', ({ message }) => {
      return `could not be run: ${message}`;
    }),
    Match.tag('ProcessSignalled', ({ signal }) => {
      return `was ended by ${signal}`;
    }),
    Match.exhaustive,
  );
};

/**
 * The failure with the outcome of a process that did not run to an exit code before its deadline.
 */
const unfinished = (reason: ProcessLost | ProcessNotStarted | ProcessSignalled) => {
  return ProcessUnfinished.make({
    message: wordsOf(reason),
    reason,
  });
};

/**
 * The failure with the outcome of a process still running at its deadline.
 */
const timedOut = (after: Duration.Duration) => {
  return Effect.fail(
    ProcessUnfinished.make({
      message: `had not finished after ${Duration.format(after)}`,
      reason: ProcessTimedOut.make({
        after,
        message: `Process had not finished after ${Duration.format(after)}`,
      }),
    }),
  );
};

/**
 * Runs a command to its end within a deadline and gives one closed outcome: the run (exit code, both
 * outputs, as `runProcess` reads them) when the process exited, or `ProcessUnfinished` whose `reason` is
 * a `ProcessNotStarted` (the command could not be run), a `ProcessLost` (it started, but the platform
 * could not observe its end or output), a `ProcessSignalled` (a signal ended it, naming the signal and
 * what it wrote) or a `ProcessTimedOut` (the deadline passed; the process is stopped, and killed after
 * the command's `forceKillAfter`, before the call ends). What a non-zero exit code means is the caller's
 * to decide; a caller maps the reasons, with its own error type and wording, in one place.
 *
 * It reads both outputs to their end, so a process that exits and leaves a child holding a pipe runs into the
 * deadline. With `readUntil: 'exit'` the exit of the process ends the run, with everything that wrote, for a
 * command the caller did not choose (a project's formatter, linter or test command), which may leave a program
 * behind. An output is read on after the exit until it has been quiet for a quarter of a second, for two
 * seconds at most where the program left behind goes on writing to it. What the process left in its process
 * group (a background job of a script) is stopped before the call ends, as at the deadline; only a program in a
 * group of its own, as a daemon has, runs on. The pipe that one holds may keep this program's event loop alive,
 * so a command line that reads so ends its process itself (`exitProcess` of `@microeinhundert/kit-foundation`).
 *
 * Several runs that share one deadline are each given the time left until it (`timeLeft`), and none is started once
 * that is zero, since a deadline of zero may start the command before it stops it.
 */
export const runBoundedProcess = Effect.fn('runBoundedProcess')(function* (command: ChildProcess.Command, deadline: Duration.Duration, reading: ProcessReading = {}) {
  return yield* runProcessStaged(command, reading).pipe(
    Effect.mapError(unfinished),
    Effect.timeoutOrElse({
      duration: deadline,
      orElse: () => {
        return timedOut(deadline);
      },
    }),
  );
});
