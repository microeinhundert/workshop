import { Array, Effect, Equal, Function, Option, pipe, String } from 'effect';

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
 * How many characters a diagnostic spans, 0 for one without a label.
 */
const lengthOf = ({ labels }: Diagnostic): number => {
  return pipe(
    Array.head(labels),
    Option.flatMap(({ span }) => {
      return Option.fromUndefinedOr(span.length);
    }),
    Option.getOrElse(Function.constant(0)),
  );
};

/**
 * The problems of a report as one line each, in one order whatever order Oxlint's threads finished the files in. How
 * much each spans is part of it, since a fix may uncover the same problem at the same place, as the outer of two pairs
 * of needless parentheses does.
 */
export const problemLines = (diagnostics: readonly Diagnostic[]): readonly string[] => {
  return Array.sort(
    Array.map(diagnostics, (diagnostic) => {
      return `${placeOf(diagnostic)}+${lengthOf(diagnostic)} ${diagnostic.message}`;
    }),
    String.Order,
  );
};

/**
 * How many times a fix run applies the fixes at most. In one pass Oxlint drops a fix whose text overlaps another's (the
 * line break of `house/require-multiline-objects` inside an object whose keys `perfectionist/sort-objects` moves), and
 * a fix can orphan an import or unlock another rule's fix, which only the next pass applies; the passes stop earlier
 * once one changes nothing. `lint:fix` stops after as many.
 */
const MAX_FIX_PASSES = 6;

/**
 * What the fix passes of a run left: the problems of the lint after the last one ({@link problemLines}), and whether
 * that pass changed nothing.
 */
export interface FixState {
  readonly problems: readonly string[];
  readonly settled: boolean;
}

/**
 * The fix passes of a run: the lint that applies the fixes and the one that fixes nothing, each printing its report as
 * JSON (`-f json`), and the message of a failure of either.
 */
interface FixPasses<Failure, Requirements> {
  readonly describe: (detail: string) => string;
  readonly fix: Effect.Effect<string, Failure, Requirements>;
  readonly lint: Effect.Effect<string, Failure, Requirements>;
}

/**
 * The problems a report holds ({@link problemLines}). Output that is no report fails with the message the given
 * function makes of what went wrong.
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
 * Applies the fixes once, from the problems of the lint before, and lints again: the state is settled when the pass
 * left that lint's report. The report of the pass itself does not tell, since it leaves out what the pass fixed and
 * cannot show what its fixes made possible; it is read only to know that the pass ran.
 */
const fixOnce = Effect.fnUntraced(function* <Failure, Requirements>(passes: FixPasses<Failure, Requirements>, before: readonly string[]) {
  const fixed = yield* passes.fix;

  yield* reportedProblems(fixed, passes.describe);

  const problems = yield* lintedProblems(passes);

  const state: FixState = {
    problems,
    settled: Equal.equals(before, problems),
  };

  return state;
});

/**
 * Repeats a fix pass, up to {@link MAX_FIX_PASSES} times, until one changes nothing ({@link fixOnce}), starting from
 * the problems of the lint before the first; without them it lints first. It is how both `house-lint --fix` and
 * `lint:fix` tell that the fixes have settled. A pass or a lint that cannot run, or that prints no report, fails at
 * once.
 */
export const settledPasses = Effect.fnUntraced(function* <Failure, Requirements>(passes: FixPasses<Failure, Requirements>, known: Option.Option<readonly string[]>) {
  const before = yield* Option.match(known, {
    onNone: () => {
      return lintedProblems(passes);
    },
    onSome: Effect.succeed<readonly string[]>,
  });

  const initial: FixState = {
    problems: before,
    settled: false,
  };

  return yield* Effect.reduce(Array.range(1, MAX_FIX_PASSES), Function.constant(initial), (state) => {
    if (state.settled) {
      return Effect.succeed(state);
    }

    return fixOnce(passes, state.problems);
  });
});

/**
 * The line a fix run prints, to standard error, when the last of its passes still changed the report, with the number
 * of problems that remain where it is known.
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
