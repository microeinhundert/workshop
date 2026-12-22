import { Array, Console, Duration, Effect, Equal, Function, Number, Option, Predicate, Stdio, Stream, String } from 'effect';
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
 * The problems of a report as one line each, in one order whatever order Oxlint's threads finished the files in.
 */
const problemLines = (diagnostics: readonly Diagnostic[]): readonly string[] => {
  return Array.sort(
    Array.map(diagnostics, (diagnostic) => {
      return `${placeOf(diagnostic)} ${diagnostic.message}`;
    }),
    String.Order,
  );
};

/**
 * The places of the files in a lint report that could not be parsed (the diagnostics with no rule), and the problems
 * the report holds, as {@link problemLines}. Output that is no decodable report (Oxlint could not load its
 * configuration, `npx` could not find the wrapper) fails with the message the given function makes of what went wrong
 * and the output, and the decoding error as the cause.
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
    problems: problemLines(report.diagnostics),
  };
});

/**
 * Lints with the given arguments and prints the report as JSON; its standard error is passed through.
 */
const jsonLint = Effect.fn('jsonLint')((args: readonly string[]) => {
  return ChildProcessSpawner.ChildProcessSpawner.use((childProcessSpawner) => {
    return childProcessSpawner.string(lintCommand(['-f', 'json', ...args]));
  });
});

/**
 * Lints without fixing, as a report.
 */
const jsonReport = (args: readonly string[]) => {
  return jsonLint(Array.filter(args, Predicate.not(isFixFlag)));
};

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
 * How many times a fix run applies the fixes at most. In one pass Oxlint drops a fix whose text overlaps another's (the
 * line break of `house/require-multiline-objects` inside an object whose keys `perfectionist/sort-objects` moves), and
 * a fix can orphan an import or unlock another rule's fix, which only the next pass applies; the passes stop earlier
 * once one leaves the report as the one before it. `lint:fix` stops after as many.
 */
const MAX_FIX_PASSES = 6;

/**
 * What the fix passes of a run left: the problems of the last report that could be read ({@link problemLines}), and
 * whether another pass would change nothing.
 */
interface FixState {
  readonly problems: readonly string[];
  readonly settled: boolean;
}

/**
 * The state after a pass that printed the given output: settled when it leaves no problem or the problems of the pass
 * before, compared in one order ({@link problemLines}), since Oxlint's threads finish the files in any. Output that is
 * no report leaves the state as it was: the lint after the passes shows why.
 */
const afterPass = Effect.fnUntraced(function* (state: FixState, output: string) {
  const report = yield* Effect.option(decodeReport(output));

  return Option.match(report, {
    onNone: Function.constant(state),
    onSome: ({ diagnostics }): FixState => {
      const problems = problemLines(diagnostics);

      return {
        problems,
        settled: Array.isReadonlyArrayEmpty(problems) || Equal.equals(problems, state.problems),
      };
    },
  });
});

/**
 * Repeats a fix pass, which reports as JSON (`-f json`) and gives what it printed, up to {@link MAX_FIX_PASSES} times,
 * until one leaves nothing for the next one to fix, starting from the problems before the first. It is how both
 * `house-lint --fix` and `lint:fix` tell that the fixes have settled.
 */
export const settledPasses = <Failure, Requirements>(pass: Effect.Effect<string, Failure, Requirements>, before: readonly string[]) => {
  const initial: FixState = {
    problems: before,
    settled: false,
  };

  return Effect.reduce(Array.range(1, MAX_FIX_PASSES), Function.constant(initial), (state) => {
    if (state.settled) {
      return Effect.succeed(state);
    }

    return Effect.flatMap(pass, (output) => {
      return afterPass(state, output);
    });
  });
};

/**
 * Applies the fixes with the given arguments until they settle ({@link settledPasses}). A pass that does not start
 * counts as one that printed nothing: the relayed run after the passes shows why.
 */
const fixPasses = Effect.fn('fixPasses')((args: readonly string[], before: readonly string[]) => {
  return settledPasses(Effect.orElseSucceed(jsonLint(args), Function.constant('')), before);
});

/**
 * The line a fix run prints after it ran: how many problems the fix removed from the report of the run before it, and
 * how many remain in the report of a lint after it.
 */
const lintFixed = (before: number, after: number): string => {
  return `Lint fixed ${Number.max(before - after, 0)} problem(s); ${after} remain.`;
};

/**
 * The number of problems left once the passes ran: the last pass's, when it changed nothing, and otherwise those of a
 * lint without fixing; none when that lint does not start or prints no report, since the fixes are written by then.
 */
const remainingAfter = Effect.fn('remainingAfter')(function* (args: readonly string[], { problems, settled }: FixState) {
  if (settled) {
    return Option.some(problems.length);
  }

  const report = yield* Effect.option(Effect.flatMap(jsonReport(args), decodeReport));

  return Option.map(report, ({ diagnostics }) => {
    return diagnostics.length;
  });
});

/**
 * What a fix run changed: the number of problems before its passes, and what they left.
 */
interface FixOutcome {
  readonly before: number;
  readonly left: FixState;
}

/**
 * Prints {@link lintFixed} for a fix run, and nothing where the problems left cannot be counted.
 */
const printFixed = Effect.fn('printFixed')(function* (args: readonly string[], { before, left }: FixOutcome) {
  const remaining = yield* remainingAfter(args, left);

  if (Option.isSome(remaining)) {
    yield* Console.log(lintFixed(before, remaining.value));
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
 * The problems a fix run starts from, and a refusal ({@link fixRefused}) when a file does not parse.
 */
const precheck = Effect.fn('precheck')(function* (args: readonly string[]) {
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
 * Applies the fixes of a run whose files all parse ({@link precheck}).
 */
const applyFixes = Effect.fn('applyFixes')(function* (args: readonly string[]) {
  const problems = yield* precheck(args);
  const left = yield* fixPasses(args, problems);

  const outcome: FixOutcome = {
    before: problems.length,
    left,
  };

  return outcome;
});

/**
 * Lints the package in the working directory with the given Oxlint arguments, through the `effect-tsgo` wrapper its
 * configuration needs (spawned through `npx`, so it also runs outside an npm script), with Oxlint's report relayed
 * unchanged. It prints {@link LINT_PASSED} when Oxlint ends with 0, and otherwise prints {@link lintFailed} and fails
 * with the code Oxlint ended with, after {@link unresolvedNamesNotice} when the report holds names or modules
 * TypeScript cannot resolve, the cause of the type-aware reports at their places. A run that fixes (`--fix`,
 * `--fix-suggestions`, `--fix-dangerously`) first lints once without fixing and refuses to fix when a file does not
 * parse ({@link fixRefused}), then applies the fixes until a pass leaves nothing more to fix ({@link fixPasses}).
 */
export const runPackageLint = Effect.fn('runPackageLint')(function* (args: readonly string[]) {
  const fixed = yield* Effect.when(applyFixes(args), Effect.succeed(Array.some(args, isFixFlag)));

  const { exitCode, report } = yield* relayedLint(args);

  if (Option.isSome(fixed)) {
    yield* printFixed(args, fixed.value);
  }

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* failLint(exitCode, report);
  }

  yield* Console.log(LINT_PASSED);

  return exitCode;
});
