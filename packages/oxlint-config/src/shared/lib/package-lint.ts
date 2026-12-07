import { Array, Console, Duration, Effect, Function, Option, Predicate } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { Diagnostic } from './lint-diagnostic.ts';
import { decodeReport, lintRunMessage, withoutRule } from './lint-report.ts';
import { LintRunFailed } from './lint-run-failures.ts';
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
 * The Oxlint flags that write fixes into files.
 */
const FIX_FLAGS: readonly string[] = ['--fix', '--fix-dangerously', '--fix-suggestions'];

/**
 * The line a fix run prints, to standard error, when it refuses to fix: Oxlint recovers from a syntax error and still
 * applies the fixes of the rules to the tree it recovered, and a fixer of `effect-tsgo` (`sync-to-succeed`) then writes
 * text that is no longer the code the file held, such as arrow bodies collapsed and a closing brace gone (#1396). Each
 * place is `<file>:<line>:<column>` of a diagnostic with no rule.
 */
export const fixRefused = (places: readonly string[]): string => {
  return `Lint fix refused: Oxlint cannot parse ${Array.join(places, ', ')}, and a fix of a file it recovered from may rewrite it into broken code. Repair the syntax first.`;
};

/**
 * How long Oxlint gets to stop when the lint is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Whether an argument is one of the {@link FIX_FLAGS}.
 */
const isFixFlag = (arg: string): boolean => {
  return Array.contains(FIX_FLAGS, arg);
};

/**
 * The command that lints with the given Oxlint arguments through the `effect-tsgo` wrapper, in the given directory (the
 * working directory without one). Its standard error is always passed through, so the reason a run printed no report
 * stays visible; its standard output is passed through or piped, as given.
 */
const lintCommand = (args: readonly string[], stdout: 'inherit' | 'pipe', cwd?: string) => {
  return ChildProcess.make('npx', ['effect-tsgo', '--tsrs-lint', 'vp', 'lint', ...args], {
    cwd,
    forceKillAfter: SHUTDOWN_GRACE,
    stderr: 'inherit',
    stdin: 'ignore',
    stdout,
  });
};

/**
 * A diagnostic's place, `<file>:<line>:<column>` of its first label, `<file>:1:1` for one without a label.
 */
const placeOf = ({ filename, labels }: Diagnostic): string => {
  return Option.match(Array.head(labels), {
    onNone: Function.constant(`${filename}:1:1`),
    onSome: ({ span }) => {
      return `${filename}:${span.line}:${span.column}`;
    },
  });
};

/**
 * Prints the message to standard error and fails with the exit code the process ends with.
 */
const failReported = Effect.fn('failReported')(function* (exitCode: number, message: string) {
  yield* Console.error(message);

  return yield* LintReported.make({
    exitCode,
    message,
  });
});

/**
 * Lints without fixing, as a report, and lists the places of the files in it that could not be parsed (the diagnostics
 * with no rule). A pre-check that prints no decodable report (Oxlint could not load its configuration, `npx` could not
 * find the wrapper) fails with the output it printed as the message and the decoding error as the cause; its standard
 * error is passed through.
 */
const unparsablePlaces = Effect.fn('unparsablePlaces')(function* (args: readonly string[], directory?: string) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const output = yield* childProcessSpawner.string(lintCommand(['-f', 'json', ...Array.filter(args, Predicate.not(isFixFlag))], 'pipe', directory));

  const report = yield* Effect.mapError(decodeReport(output), (cause) => {
    return LintRunFailed.make({
      cause,
      message: `The lint to find files Oxlint cannot parse printed no report, so no file is fixed (its standard error is above); standard output:\n${output}`,
    });
  });

  return Array.map(withoutRule(report.diagnostics), placeOf);
});

/**
 * Refuses to fix the package in a directory when Oxlint cannot parse one of its files, the guard `lint:fix` shares with
 * {@link runPackageLint}: fails with a {@link LintRunFailed} that names each file (`<folder>/<file>:<line>:<column>`, the
 * folder being the package's from the repository root) and passes otherwise.
 */
export const refuseUnparsable = Effect.fn('refuseUnparsable')(function* (directory: string, name: string, folder: string) {
  const places = yield* unparsablePlaces(['.'], directory);

  if (Array.isReadonlyArrayNonEmpty(places)) {
    return yield* LintRunFailed.make({
      message: lintRunMessage(
        name,
        fixRefused(
          Array.map(places, (place) => {
            return `${folder}/${place}`;
          }),
        ),
      ),
    });
  }
});

/**
 * Lints the package in the working directory with the given Oxlint arguments, through the `effect-tsgo` wrapper its
 * configuration needs (spawned through `npx`, so it also runs outside an npm script), with Oxlint's own output passed
 * through. It prints {@link LINT_PASSED} when Oxlint ends with 0, and otherwise prints {@link lintFailed} and fails with
 * the code Oxlint ended with. A run that fixes (`--fix`, `--fix-suggestions`, `--fix-dangerously`) first lints once
 * without fixing and refuses to fix when a file does not parse ({@link fixRefused}).
 */
export const runPackageLint = Effect.fn('runPackageLint')(function* (args: readonly string[]) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const unparsable = Array.some(args, isFixFlag)
    ? yield* unparsablePlaces(args).pipe(
        Effect.catchTag('LintRunFailed', ({ message }) => {
          return failReported(ChildProcessSpawner.ExitCode(1), message);
        }),
      )
    : [];

  if (Array.isReadonlyArrayNonEmpty(unparsable)) {
    return yield* failReported(ChildProcessSpawner.ExitCode(1), fixRefused(unparsable));
  }

  const exitCode = yield* childProcessSpawner.exitCode(lintCommand(args, 'inherit'));

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* failReported(exitCode, lintFailed(exitCode));
  }

  yield* Console.log(LINT_PASSED);

  return exitCode;
});
