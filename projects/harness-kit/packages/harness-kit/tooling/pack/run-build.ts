import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { NO_BUILD_VARIABLE } from './ensure-built.ts';
import { PackFailed } from './pack-failures.ts';

/**
 * How long the build may take to stop once interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * What to do to run the suites that need no bundle where the build fails.
 */
const NO_BUILD_ADVICE = `set ${NO_BUILD_VARIABLE}=true to run the suites that do not need the bundle (the bundled-bin tests then stop on it).`;

/**
 * Runs the package's build (`node tooling/pack/build.ts`, its output written as it comes) and fails unless it exits 0.
 */
export const runBuild = Effect.fnUntraced(function* (packageRoot: string) {
  const ended = yield* runProcess(
    ChildProcess.make('node', ['tooling/pack/build.ts'], {
      cwd: packageRoot,
      forceKillAfter: SHUTDOWN_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  ).pipe(
    Effect.mapError((error) => {
      return PackFailed.make({
        message: `the build could not run: ${error.message}; ${NO_BUILD_ADVICE}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* PackFailed.make({
      message: `the build exited ${ended.exitCode}; its output is above; ${NO_BUILD_ADVICE}`,
    });
  }

  return ended;
});
