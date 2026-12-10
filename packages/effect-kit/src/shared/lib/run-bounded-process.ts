import { Duration, Effect } from 'effect';
import type { PlatformError } from 'effect/PlatformError';
import type { ChildProcess } from 'effect/process';

import { ProcessNotStarted, type ProcessSignalled, ProcessTimedOut, ProcessUnfinished } from '#src/shared/lib/process-failures.ts';
import { runProcess } from '#src/shared/lib/run-process.ts';

/**
 * How long a process that is being stopped gets to end after `SIGTERM` before it is killed, for a command that has no
 * reason to differ. It goes in the command's own `forceKillAfter` (`house/require-child-process-force-kill` asks for the
 * option on every command), which is where the spawner reads it.
 */
export const PROCESS_GRACE = Duration.seconds(1);

/**
 * The failure with the outcome of a command that could not be run.
 */
const notStarted = (error: PlatformError) => {
  return Effect.fail(
    ProcessUnfinished.make({
      message: `could not be run: ${error.message}`,
      reason: ProcessNotStarted.make({
        cause: error,
        message: error.message,
      }),
    }),
  );
};

/**
 * The failure with the outcome of a process a signal ended.
 */
const signalled = (error: ProcessSignalled) => {
  return Effect.fail(
    ProcessUnfinished.make({
      message: `was ended by ${error.signal}`,
      reason: error,
    }),
  );
};

/**
 * The failure with the outcome of a process still running at its deadline.
 */
const timedOut = (after: Duration.Duration) => {
  return Effect.fail(
    ProcessUnfinished.make({
      message: `had not ended after ${Duration.format(after)}`,
      reason: ProcessTimedOut.make({
        after,
        message: `Process had not ended after ${Duration.format(after)}`,
      }),
    }),
  );
};

/**
 * Runs a command to its end within a deadline and gives one closed outcome: the run (exit code, both outputs, as
 * `runProcess` reads them) when the process exited, or `ProcessUnfinished` whose `reason` is a `ProcessNotStarted` (the
 * command could not be run), a `ProcessSignalled` (a signal ended it, naming the signal and what it wrote) or a
 * `ProcessTimedOut` (the deadline passed; the process is stopped, and killed after the command's `forceKillAfter`, before
 * the call ends). What a non-zero exit code means is the caller's to decide; a caller maps the three reasons, with its
 * own error type and wording, in one place.
 */
export const runBoundedProcess = (command: ChildProcess.Command, deadline: Duration.Duration) => {
  return runProcess(command).pipe(
    Effect.catchTags({
      PlatformError: notStarted,
      ProcessSignalled: signalled,
    }),
    Effect.timeoutOrElse({
      duration: deadline,
      orElse: () => {
        return timedOut(deadline);
      },
    }),
  );
};
