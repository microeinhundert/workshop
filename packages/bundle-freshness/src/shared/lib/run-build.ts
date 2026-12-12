import { LookupTable, runProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Effect, Function, Match, Option, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { HeldLockToken, LOCK_TOKEN_VARIABLE } from '#src/shared/lib/build-lock-owner.ts';
import type { BundleConfig } from '#src/shared/model/bundle-config.ts';
import { PackFailed } from '#src/shared/model/pack-failures.ts';

/**
 * Where the build's output goes: `inherit` writes it as it comes, to the run's own output, as a person running the
 * build reads it; `capture` collects it, and a failure names what the build wrote (standard error, or standard output
 * where standard error is empty, as `vp pack` reports there), as a test reads it.
 */
export type BuildOutput = 'capture' | 'inherit';

/**
 * The command that runs a package's build, as a program and its arguments.
 */
export interface BuildCommand {
  readonly args: readonly string[];
  readonly command: string;
  readonly output?: BuildOutput;
}

/**
 * How the build's standard output and standard error are opened in each output mode.
 */
const STREAMS = LookupTable.make<BuildOutput, 'inherit' | 'pipe'>({
  capture: 'pipe',
  inherit: 'inherit',
});

/**
 * What to do to run the suites that need no bundle where the build fails.
 */
const noBuildAdvice = (config: Pick<BundleConfig, 'noBuildVariable'>) => {
  return `set ${config.noBuildVariable}=true to run the suites that do not need the bundle (the bundled-bin tests then stop on it).`;
};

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
 * What a build that exited wrote: its exit code and the two streams, empty where it did not collect them.
 */
interface BuildWritten {
  readonly exitCode: number;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * How a build that exited with the given code and wrote the given output failed, for its output mode: its standard
 * error, or its standard output where standard error is empty.
 */
const exitMessage = (advice: string, output: BuildOutput, written: BuildWritten) => {
  return Match.value(output).pipe(
    Match.when('inherit', () => {
      return `the build exited ${written.exitCode}; its output is above; ${advice}`;
    }),
    Match.when('capture', () => {
      // `vp pack` reports its failures on standard output, so a build that wrote nothing to standard error names that.
      const text = String.trim(String.isNonEmpty(String.trim(written.stderr)) ? written.stderr : written.stdout);

      return `the build exited ${written.exitCode} and wrote: ${text}; ${advice}`;
    }),
    Match.exhaustive,
  );
};

/**
 * Runs the package's build (its output written as it comes, or collected with `capture`) and fails unless it exits 0. A
 * run that holds the build lock passes its token on (`LOCK_TOKEN_VARIABLE`), so that the build does not wait for the
 * lock its parent holds.
 */
export const runBuild = Effect.fnUntraced(function* (packageRoot: string, config: Pick<BundleConfig, 'noBuildVariable'>, build: BuildCommand) {
  const output = build.output ?? 'inherit';
  const heldLockToken = yield* HeldLockToken;
  const stream = STREAMS.get(output);

  const ended = yield* runProcess(
    ChildProcess.make(build.command, build.args, {
      cwd: packageRoot,
      env: lockEnvironment(heldLockToken),
      extendEnv: true,
      forceKillAfter: WRITE_GRACE,
      stderr: stream,
      stdin: 'ignore',
      stdout: stream,
    }),
  ).pipe(
    Effect.mapError((error) => {
      return PackFailed.make({
        message: `the build could not run: ${error.message}; ${noBuildAdvice(config)}`,
      });
    }),
  );

  if (ended.exitCode !== 0) {
    return yield* PackFailed.make({
      message: exitMessage(noBuildAdvice(config), output, ended),
    });
  }

  return ended;
});
