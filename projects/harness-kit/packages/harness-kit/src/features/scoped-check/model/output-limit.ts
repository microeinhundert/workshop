import { Array, Function, Option, pipe, String } from 'effect';

import { countedNoun } from '#src/shared/model/counted-noun.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * How much of a check's output the agent is shown.
 */
export interface OutputLimits {
  /**
   * The most characters of each line.
   */
  readonly maxLineChars: number;
  /**
   * The most lines.
   */
  readonly maxLines: number;
}

/**
 * A line of a check's output to show.
 */
interface ShownLine {
  readonly line: string;
  /**
   * What is said after the line and never cut, such as how many repeats of it were folded into it.
   */
  readonly mark: Option.Option<string>;
}

/**
 * Folds the lines of a check's output into those to show.
 */
export type FoldLines = (lines: readonly string[]) => readonly ShownLine[];

/**
 * A check's output as the agent reads it.
 */
interface LimitedOutput {
  /**
   * The kept lines.
   */
  readonly lines: readonly string[];
  /**
   * Whether anything was dropped or cut.
   */
  readonly shortened: boolean;
}

/**
 * Shows every line as it is, without a mark.
 */
export const showAll: FoldLines = Array.map((line) => {
  return {
    line,
    mark: Option.none(),
  };
});

/**
 * A line cut at the given length, saying how much was cut, then its mark.
 */
const shownText = (maxLineChars: number) => {
  return ({ line, mark }: ShownLine) => {
    const cut = line.length <= maxLineChars ? line : `${pipe(line, String.slice(0, maxLineChars))}... [${countedNoun(line.length - maxLineChars, 'more character')} cut]`;

    return Option.match(mark, {
      onNone: Function.constant(cut),
      onSome: (text) => {
        return `${cut} ${text}`;
      },
    });
  };
};

/**
 * Whether two lists of lines are the same.
 */
const sameLines = Array.makeEquivalence(String.Equivalence);

/**
 * At most the given number of lines, the last saying how many further lines are hidden.
 */
const capLines = (lines: readonly string[], maxLines: number) => {
  if (lines.length <= maxLines) {
    return lines;
  }

  const kept = Array.take(lines, maxLines - 1);

  return Array.append(kept, `(${lines.length - kept.length} further lines hidden)`);
};

/**
 * The blank lines a check's output starts with, as ESLint's report does, without the indentation of the first line that
 * says something.
 */
const LEADING_BLANK_LINES = /^(?:[^\S\n]*\n)+/u;

/**
 * A check's output shortened for the agent: the blank lines around it left out, its lines folded, every line cut at
 * `maxLineChars` (`... [N more characters cut]`), and at most `maxLines` lines, the last `(N further lines hidden)`.
 */
export const limitOutput = (text: string, fold: FoldLines, limits: OutputLimits): LimitedOutput => {
  const lines = pipe(text, String.trimEnd, String.replace(LEADING_BLANK_LINES, ''), String.split('\n'));
  const limited = capLines(Array.map(fold(lines), shownText(limits.maxLineChars)), limits.maxLines);

  return {
    lines: limited,
    shortened: !sameLines(limited, lines),
  };
};

/**
 * Where the full output of a check is, said below what the agent is shown of it, which it calls shortened where it is.
 */
export const fullOutputText = (shortened: boolean, log: string) => {
  const where = `The full output is in ${shownName(log)}.`;

  if (shortened) {
    return `The output above is shortened. ${where}`;
  }

  return where;
};
