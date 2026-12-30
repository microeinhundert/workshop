import { Array, Effect, Equal, Function, Option, String } from 'effect';

import type { Diagnostic } from './lint-diagnostic.ts';
import { decodeReport } from './lint-report.ts';
import { LintRunFailed } from './lint-run-failures.ts';

/**
 * A diagnostic's place, `<file>:<line>:<column>` of its first label, `<file>:1:1` for one without a label.
 */
export const placeOf = ({ filename, labels }: Diagnostic): string => {
  return Option.match(Array.head(labels), {
    onNone: Function.constant(`${filename}:1:1`),
    onSome: ({ span }) => {
      return `${filename}:${span.line}:${span.column}`;
    },
  });
};

/**
 * The problems of a report as one line each, in one order whatever order Oxlint's threads finished the files in.
 */
export const problemLines = (diagnostics: readonly Diagnostic[]): readonly string[] => {
  return Array.sort(
    Array.map(diagnostics, (diagnostic) => {
      return `${placeOf(diagnostic)} ${diagnostic.message}`;
    }),
    String.Order,
  );
};

/**
 * How many times a fix run applies the fixes at most. In one pass Oxlint drops a fix whose text overlaps
 * another's (the line break of `house/require-multiline-objects` inside an object whose keys
 * `perfectionist/sort-objects` moves), and a fix can orphan an import or unlock another rule's fix, which only
 * the next pass applies; the passes stop earlier once one changes nothing. `lint:fix` stops after as many.
 */
const MAX_FIX_PASSES = 6;

/**
 * What the fix passes of a run left: the problems of the lint after the
 * last one ({@link problemLines}), and whether that pass changed nothing.
 */
export interface FixState {
  readonly problems: readonly string[];
  readonly settled: boolean;
}

/**
 * The fix passes of a run: the lint that applies the fixes and the one that fixes nothing,
 * each printing its report as JSON (`-f json`), and the message of a failure of either.
 */
interface FixPasses<Failure, Requirements> {
  readonly describe: (detail: string) => string;
  readonly fix: Effect.Effect<string, Failure, Requirements>;
  readonly lint: Effect.Effect<string, Failure, Requirements>;
}

/**
 * The problems a report holds ({@link problemLines}). Output that is no
 * report fails with the message the given function makes of what went wrong.
 */
const reportedProblems = Effect.fnUntraced(function* (output: string, describe: (detail: string) => string) {
  const { diagnostics } = yield* Effect.mapError(decodeReport(output), (cause) => {
    return LintRunFailed.make({
      cause,
      message: describe(`a fix pass, or the lint after it, printed no report, so the fixes stopped there; standard output:\n${output}`),
    });
  });

  return problemLines(diagnostics);
});

/**
 * The problems the lint of a run's passes reports, which fixes nothing.
 */
const lintedProblems = <Failure, Requirements>({ describe, lint }: FixPasses<Failure, Requirements>) => {
  return Effect.flatMap(lint, (output) => {
    return reportedProblems(output, describe);
  });
};

/**
 * The state a lint that fixes nothing leaves, given its problems:
 * settled where it finds none, since there is nothing to fix.
 */
const linted = (problems: readonly string[]): FixState => {
  return {
    problems,
    settled: Array.isReadonlyArrayEmpty(problems),
  };
};

/**
 * Applies the fixes once, from the problems of the lint before. Oxlint leaves out of the report of a fixing pass what
 * the pass fixed, and nothing else, so a pass whose report is that of the lint before it fixed nothing, and the fixes
 * have settled. After any other pass a lint that fixes nothing says what is left, since the pass does not report what
 * its fixes made possible, which may read like what it fixed.
 */
const fixOnce = Effect.fnUntraced(function* <Failure, Requirements>(passes: FixPasses<Failure, Requirements>, before: readonly string[]) {
  const fixed = yield* passes.fix;
  const unfixed = yield* reportedProblems(fixed, passes.describe);

  if (Equal.equals(before, unfixed)) {
    const settled: FixState = {
      problems: before,
      settled: true,
    };

    return settled;
  }

  return yield* Effect.map(lintedProblems(passes), linted);
});

/**
 * Repeats a fix pass, up to {@link MAX_FIX_PASSES} times, until one fixes nothing ({@link fixOnce})
 * or a lint finds nothing to fix, starting from the problems of the lint before the first; without
 * them it lints first. It is how both `house-lint --fix` and `lint:fix` tell that the fixes have
 * settled. A pass or a lint that cannot run, or that prints no report, fails at once.
 */
export const settledPasses = Effect.fnUntraced(function* <Failure, Requirements>(passes: FixPasses<Failure, Requirements>, known: Option.Option<readonly string[]>) {
  const before = yield* Option.match(known, {
    onNone: () => {
      return lintedProblems(passes);
    },
    onSome: Effect.succeed<readonly string[]>,
  });

  return yield* Effect.reduce(Array.range(1, MAX_FIX_PASSES), Function.constant(linted(before)), (state) => {
    if (state.settled) {
      return Effect.succeed(state);
    }

    return fixOnce(passes, state.problems);
  });
});

/**
 * The line a fix run prints, to standard error, when the last of its passes still
 * changed the report, with the number of problems that remain where it is known.
 */
export const fixesUnsettled = (remaining: Option.Option<number>): string => {
  const left = Option.match(remaining, {
    onNone: Function.constant('how many problems remain is not known'),
    onSome: (count) => {
      return `${count} problem(s) remain`;
    },
  });

  return `The fixes did not settle in ${MAX_FIX_PASSES} passes: ${left}, and another fix run may change the files again. Fixes that undo each other are repaired by hand.`;
};

/**
 * How many times the fix passes and the formatter run in turn: a comment the formatter rewraps, or a line it joins, can
 * make a fix possible that the passes before it could not apply, and a fix leaves its output unformatted again.
 */
const FIX_FORMAT_ROUNDS = 2;

/**
 * Runs the fix passes and the formatter in turn, {@link FIX_FORMAT_ROUNDS} times, the formatter always last so the
 * output is formatted, and gives what the passes of each round left.
 */
export const fixAndFormat = <Left, Failure, Context>(fix: Effect.Effect<Left, Failure, Context>, format: Effect.Effect<unknown, Failure, Context>) => {
  return Effect.replicateEffect(Effect.tap(fix, Function.constant(format)), FIX_FORMAT_ROUNDS, {
    concurrency: 1,
  });
};
