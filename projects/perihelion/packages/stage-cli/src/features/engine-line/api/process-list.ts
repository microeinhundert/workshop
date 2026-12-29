import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessListUnanswered } from '#src/features/engine-line/model/engine-line-failures.ts';

/**
 * How long the system's process list is waited for.
 */
const LIST_DEADLINE = Duration.seconds(10);

/**
 * What the system's process list (`ps`) prints for some arguments, in UTC and English whatever the host's settings.
 * Fails with `ProcessListUnanswered`, saying why, where it cannot be run, does not end within ten seconds or ends with
 * another exit code than 0, which it also does for a process that is not there.
 */
export const processList = Effect.fnUntraced(function* (args: readonly string[]) {
  const { exitCode, stdout } = yield* runBoundedProcess(
    ChildProcess.make('ps', args, {
      env: {
        LC_ALL: 'C',
        TZ: 'UTC',
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    LIST_DEADLINE,
  ).pipe(
    Effect.mapError(({ message }) => {
      return ProcessListUnanswered.make({
        message: `it ${message}`,
      });
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ProcessListUnanswered.make({
      message: `it ended with exit code ${exitCode}`,
    });
  }

  return stdout;
});
