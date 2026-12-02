import { Array, Number, Option, Order, pipe, String } from 'effect';

/**
 * The line of a callgrind output file that holds the instructions the whole run executed: `summary: N` in the file's
 * header, or `totals: N` at its end.
 */
const TOTAL_LINE = /^(?:summary|totals):\s*(\d+)/mu;

/**
 * The instructions a run executed, from the output file `valgrind --tool=callgrind` wrote for it; none when the file
 * holds no total, such as one a run that died early left.
 */
export const instructionsOf = (callgrindOutput: string): Option.Option<number> => {
  return pipe(
    callgrindOutput,
    String.match(TOTAL_LINE),
    Option.flatMapNullishOr((match) => {
      return match[1];
    }),
    Option.flatMap(Number.parse),
  );
};

/**
 * The median of the given counts, the larger middle one for an even number of them; none for no counts.
 */
export const medianOf = (counts: readonly number[]): Option.Option<number> => {
  const sorted = Array.sort(counts, Order.Number);

  return Array.get(sorted, Math.floor(sorted.length / 2));
};

/**
 * The counts of one hook payload: those of the base build's runs and those of the working tree's.
 */
export interface PayloadCounts {
  readonly after: readonly number[];
  readonly before: readonly number[];
  readonly payload: string;
}

/**
 * A count in millions of instructions, to one decimal.
 */
const inMillions = (count: number): string => {
  return `${(count / 1e6).toFixed(1)} M`;
};

/**
 * The change from one count to another, in percent with its sign, to two decimals.
 */
const changeOf = (before: number, after: number): string => {
  const change = ((after - before) / before) * 100;
  const sign = change > 0 ? '+' : '';

  return `${sign}${change.toFixed(2)} %`;
};

/**
 * Every run's count, in the order they ran.
 */
const runs = (list: readonly number[]): string => {
  return Array.join(Array.map(list, inMillions), ' ');
};

/**
 * One line of the comparison: the payload, the median count of each build and the change, with every run's count:
 * `PreToolUse Bash: 716.2 M → 712.0 M (-0.59 %); before 716.2 M 716.3 M 716.1 M, after …`.
 */
export const comparisonLine = (counts: PayloadCounts): string => {
  const medians = Option.all([medianOf(counts.before), medianOf(counts.after)]);

  return Option.match(medians, {
    onNone: () => {
      return `${counts.payload}: no runs measured`;
    },
    onSome: ([before, after]) => {
      return `${counts.payload}: ${inMillions(before)} → ${inMillions(after)} (${changeOf(before, after)}); before ${runs(counts.before)}, after ${runs(counts.after)}`;
    },
  });
};
