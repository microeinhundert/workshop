import { Array, Console, Duration, Effect, Function, Number, Option, Predicate, Stdio, Stream, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import type { Diagnostic } from './lint-diagnostic.ts';
import { decodeReport, lintRunMessage, withoutRule } from './lint-report.ts';
import { LintRunFailed } from './lint-run-failures.ts';
import { LintReported } from './package-lint-failures.ts';
import { unresolvedNames, unresolvedNamesNotice } from './unresolved-names.ts';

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
 * The command that lints with the given Oxlint arguments through the `effect-tsgo` wrapper, its standard output piped.
 * Its standard error is always passed through, so the reason a run printed no report stays visible. Oxlint draws its
 * report in colour only for a terminal, so `colours` asks for them (`FORCE_COLOR`) when the report is relayed to one.
 */
const lintCommand = (args: readonly string[], colours = false) => {
  return ChildProcess.make('npx', ['effect-tsgo', '--tsrs-lint', 'vp', 'lint', ...args], {
    env: colours
      ? {
          FORCE_COLOR: '1',
        }
      : {},
    extendEnv: true,
    forceKillAfter: SHUTDOWN_GRACE,
    stderr: 'inherit',
    stdin: 'ignore',
    stdout: 'pipe',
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
 * The places of the files in a lint report that could not be parsed (the diagnostics with no rule), and the number of
 * problems the report holds. Output that is no
 * decodable report (Oxlint could not load its configuration, `npx` could not find the wrapper) fails with the message
 * the given function makes of what went wrong and the output, and the decoding error as the cause.
 */
const placesNotParsed = Effect.fn('placesNotParsed')(function* (output: string, describe: (detail: string) => string) {
  const report = yield* Effect.mapError(decodeReport(output), (cause) => {
    return LintRunFailed.make({
      cause,
      message: describe(`the lint to find files Oxlint cannot parse printed no report, so no file is fixed; standard output:\n${output}`),
    });
  });

  return {
    places: Array.map(withoutRule(report.diagnostics), placeOf),
    problems: report.diagnostics.length,
  };
});

/**
 * Lints without fixing, as a report; its standard error is passed through.
 */
const jsonReport = Effect.fn('jsonReport')((args: readonly string[]) => {
  return ChildProcessSpawner.ChildProcessSpawner.use((childProcessSpawner) => {
    return childProcessSpawner.string(lintCommand(['-f', 'json', ...Array.filter(args, Predicate.not(isFixFlag))]));
  });
});

/**
 * Lints without fixing and lists the places of the files in the report that could not be parsed, with the number of
 * its problems, as {@link placesNotParsed} does.
 */
const unparsablePlaces = Effect.fn('unparsablePlaces')(function* (args: readonly string[]) {
  const output = yield* jsonReport(args);

  return yield* placesNotParsed(output, (detail) => {
    return `${String.capitalize(detail)} (its standard error is above).`;
  });
});

/**
 * The line a fix run prints after it ran: how many problems the fix removed from the report of the run before it, and
 * how many remain in the report of a lint after it.
 */
export const lintFixed = (before: number, after: number): string => {
  return `Lint fixed ${Number.max(before - after, 0)} problem(s); ${after} remain.`;
};

/**
 * Prints {@link lintFixed} for a fix run, from the number of problems before it and a lint without fixing after it. A
 * count that cannot be read after the fix, because the lint did not start or printed no report, prints nothing: the
 * fixes are written by then.
 */
const printFixed = Effect.fn('printFixed')(function* (args: readonly string[], before: number) {
  const report = yield* Effect.option(Effect.flatMap(jsonReport(args), decodeReport));

  if (Option.isSome(report)) {
    yield* Console.log(lintFixed(before, report.value.diagnostics.length));
  }
});

/**
 * Runs the lint command and returns the code it ended with and the report it printed, read to its end.
 */
const lintReport = Effect.fn('lintReport')(function* (command: ChildProcess.Command) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(command);
  const report = yield* Stream.mkString(Stream.decodeText(handle.stdout));
  const exitCode = yield* handle.exitCode;

  return {
    exitCode,
    report,
  };
}, Effect.scoped);

/**
 * Lints with the given Oxlint arguments and writes the report to standard output unchanged, in colour when standard
 * output is a terminal, and returns the exit code with the report.
 */
const relayedLint = Effect.fn('relayedLint')(function* (args: readonly string[]) {
  const stdio = yield* Stdio.Stdio;
  const colours = yield* stdio.stdoutIsTerminal;
  const run = yield* lintReport(lintCommand(args, colours));

  yield* Stream.run(Stream.make(run.report), stdio.stdout());

  return run;
});

/**
 * Fails a lint that ended with the given code, after its report: prints {@link unresolvedNamesNotice} when the report
 * holds names or modules TypeScript cannot resolve, then {@link lintFailed}.
 */
const failLint = Effect.fn('failLint')(function* (exitCode: ChildProcessSpawner.ExitCode, report: string) {
  const unresolved = unresolvedNames(report);

  if (Array.isReadonlyArrayNonEmpty(unresolved)) {
    yield* Console.error(unresolvedNamesNotice(unresolved));
  }

  return yield* failReported(exitCode, lintFailed(exitCode));
});

/**
 * Refuses to fix a package when the report of its lint without fixing (`-f json`, run by the caller, which labels its
 * standard error and names the package when it cannot run) holds a file Oxlint cannot parse: the guard `lint:fix`
 * shares with {@link runPackageLint}. Fails with a {@link LintRunFailed} of the named package that names each file
 * (`<folder>/<file>:<line>:<column>`, the folder being the package's from the repository root), or the output when it
 * is no report, and passes otherwise.
 */
export const refuseUnparsable = Effect.fn('refuseUnparsable')(function* (name: string, folder: string, output: string) {
  const { places } = yield* placesNotParsed(output, (detail) => {
    return lintRunMessage(name, detail);
  });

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
 * The number of problems a fix run starts from: 0 when the run does not fix, and a refusal ({@link fixRefused}) when a
 * file does not parse.
 */
const precheck = Effect.fn('precheck')(function* (args: readonly string[], fixing: boolean) {
  if (!fixing) {
    return 0;
  }

  const { places, problems } = yield* unparsablePlaces(args).pipe(
    Effect.catchTag('LintRunFailed', ({ message }) => {
      return failReported(ChildProcessSpawner.ExitCode(1), message);
    }),
  );

  if (Array.isReadonlyArrayNonEmpty(places)) {
    return yield* failReported(ChildProcessSpawner.ExitCode(1), fixRefused(places));
  }

  return problems;
});

/**
 * Lints the package in the working directory with the given Oxlint arguments, through the `effect-tsgo` wrapper its
 * configuration needs (spawned through `npx`, so it also runs outside an npm script), with Oxlint's report relayed
 * unchanged. It prints {@link LINT_PASSED} when Oxlint ends with 0, and otherwise prints {@link lintFailed} and fails
 * with the code Oxlint ended with, after {@link unresolvedNamesNotice} when the report holds names or modules
 * TypeScript cannot resolve, the cause of the type-aware reports at their places. A run that fixes (`--fix`,
 * `--fix-suggestions`, `--fix-dangerously`) first lints once without fixing and refuses to fix when a file does not
 * parse ({@link fixRefused}).
 */
export const runPackageLint = Effect.fn('runPackageLint')(function* (args: readonly string[]) {
  const fixing = Array.some(args, isFixFlag);
  const problems = yield* precheck(args, fixing);

  const { exitCode, report } = yield* relayedLint(args);

  if (fixing) {
    yield* printFixed(args, problems);
  }

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* failLint(exitCode, report);
  }

  yield* Console.log(LINT_PASSED);

  return exitCode;
});
