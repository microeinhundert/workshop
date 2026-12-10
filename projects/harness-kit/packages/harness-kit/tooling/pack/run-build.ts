import { LookupTable, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, Match, Option, String } from 'effect';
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
 * Where the build's output goes: `inherit` writes it as it comes, to the run's own output, as a person running the
 * build reads it; `capture` collects it, and a failure names what the build wrote (standard error, or standard output
 * where standard error is empty, as `vp pack` reports there), as a test reads it.
 */
export type BuildOutput = 'capture' | 'inherit';

/**
 * How the build's standard output and standard error are opened in each output mode.
 */
const STREAMS = LookupTable.make<BuildOutput, 'inherit' | 'pipe'>({
  capture: 'pipe',
  inherit: 'inherit',
});

/**
 * How a build that exited with the given code and wrote the given output failed, for its output mode: its standard
 * error, or its standard output where standard error is empty.
 */
const exitMessage = (output: BuildOutput, exitCode: number, written: { readonly stderr: string; readonly stdout: string }) => {
  return Match.value(output).pipe(
    Match.when('inherit', () => {
      return `the build exited ${exitCode}; its output is above; ${NO_BUILD_ADVICE}`;
    }),
    Match.when('capture', () => {
      // `vp pack` reports its failures on standard output, so a build that wrote nothing to standard error names that.
      const text = String.trim(String.isNonEmpty(String.trim(written.stderr)) ? written.stderr : written.stdout);

      return `the build exited ${exitCode} and wrote: ${text}; ${NO_BUILD_ADVICE}`;
    }),
    Match.exhaustive,
  );
};

/**
 * Runs the package's build (`node tooling/pack/build.ts`, its output written as it comes, or collected with `capture`)
 * and fails unless it exits 0. A run that holds the build lock passes its token on (`LOCK_TOKEN_VARIABLE`), so that the
 * build does not wait for the lock its parent holds.
 */
export const runBuild = Effect.fnUntraced(function* (packageRoot: string, output: BuildOutput = 'inherit') {
  const heldLockToken = yield* HeldLockToken;
  const stream = STREAMS.get(output);

  const ended = yield* runProcess(
    ChildProcess.make('node', ['tooling/pack/build.ts'], {
      cwd: packageRoot,
      env: lockEnvironment(heldLockToken),
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stderr: stream,
      stdin: 'ignore',
      stdout: stream,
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
      message: exitMessage(output, ended.exitCode, ended),
    });
  }

  return ended;
});
