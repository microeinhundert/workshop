import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, Option } from 'effect';
import { ChildProcess } from 'effect/process';

import { HeldLockToken, LOCK_TOKEN_VARIABLE } from './build-lock-owner.ts';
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
 * The environment a build inherits from the run that holds the build lock: its token, where there is one.
 */
const lockEnvironment = (token: Option.Option<string>) => {
  return Option.match(token, {
    onNone: Function.constant({}),
    onSome: (held) => {
      return {
        [LOCK_TOKEN_VARIABLE]: held,
      };
    },
  });
};

/**
 * Runs the package's build (`node tooling/pack/build.ts`, its output written as it comes) and fails unless it exits 0. A run that holds the
 * build lock passes its token on (`LOCK_TOKEN_VARIABLE`), so that the build does not wait for the lock its parent holds.
 */
export const runBuild = Effect.fnUntraced(function* (packageRoot: string) {
  const heldLockToken = yield* HeldLockToken;

  const ended = yield* runProcess(
    ChildProcess.make('node', ['tooling/pack/build.ts'], {
      cwd: packageRoot,
      env: lockEnvironment(heldLockToken),
      extendEnv: true,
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
