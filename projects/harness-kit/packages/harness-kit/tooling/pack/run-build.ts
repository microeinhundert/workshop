import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { PackFailed } from './pack-failures.ts';

/**
 * How long the build may take to stop once interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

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
        message: `the build could not run: ${error.message}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* PackFailed.make({
      message: `the build exited ${ended.exitCode}; its output is above.`,
    });
  }

  return ended;
});
