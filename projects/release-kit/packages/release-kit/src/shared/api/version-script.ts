import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ChangesetsFailed } from '#src/shared/model/changesets-failures.ts';

/**
 * How long a workspace's `version` script may take before it is stopped.
 */
const SCRIPT_TIMEOUT = Duration.minutes(5);

/**
 * How long a stopped `version` script has to end before it is killed.
 */
const SCRIPT_GRACE = Duration.seconds(5);

/**
 * Runs a versioned workspace's `version` npm script in its folder, once Changesets has applied its version, so that the
 * workspace can stamp the version into other files; a script that cannot run or exits non-zero fails, naming the
 * workspace and what the script wrote to standard error.
 */
export const runVersionScript = Effect.fn('runVersionScript')(function* (name: string, folder: string) {
  const fix = `Make the \`version\` script of ${name} succeed when run with \`npm run version\` in ${folder}.`;

  const run = yield* runProcess(
    ChildProcess.make('npm', ['run', '--silent', 'version'], {
      cwd: folder,
      forceKillAfter: SCRIPT_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(
    Effect.timeout(SCRIPT_TIMEOUT),
    Effect.mapError((error) => {
      return ChangesetsFailed.make({
        fix,
        message: `The \`version\` script of ${name} could not run: ${error.message}.`,
      });
    }),
  );

  if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ChangesetsFailed.make({
      fix,
      message: `The \`version\` script of ${name} exited with ${run.exitCode}: ${String.trim(run.stderr)}`,
    });
  }
});
