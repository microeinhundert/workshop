import { Console, Duration, Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { LintReported } from './package-lint-failures.ts';

/**
 * The line a package's lint prints when it passes. Oxlint prints nothing then when it detects a coding agent (its
 * `agent` output format), so a clean run piped through `tail` looked the same as one that never ran.
 */
export const LINT_PASSED = 'Lint passed: 0 problems.';

/**
 * The line a package's lint prints, to standard error, when Oxlint ends with another code, its report being above.
 */
export const lintFailed = (exitCode: number): string => {
  return `Lint failed with exit code ${exitCode}: the problems are listed above.`;
};

/**
 * How long Oxlint gets to stop when the lint is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Lints the package in the working directory with the given Oxlint arguments, through the `effect-tsgo` wrapper its
 * configuration needs (spawned through `npx`, so it also runs outside an npm script), with Oxlint's own output passed
 * through. It prints {@link LINT_PASSED} when Oxlint ends with 0, and otherwise prints {@link lintFailed} and fails with
 * the code Oxlint ended with.
 */
export const runPackageLint = Effect.fn('runPackageLint')(function* (args: readonly string[]) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const exitCode = yield* childProcessSpawner.exitCode(
    ChildProcess.make('npx', ['effect-tsgo', '--tsrs-lint', 'vp', 'lint', ...args], {
      forceKillAfter: SHUTDOWN_GRACE,
      stderr: 'inherit',
      stdin: 'ignore',
      stdout: 'inherit',
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    const message = lintFailed(exitCode);

    yield* Console.error(message);

    return yield* LintReported.make({
      exitCode,
      message,
    });
  }

  yield* Console.log(LINT_PASSED);

  return exitCode;
});
