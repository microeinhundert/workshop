import { Array, pipe, type Predicate, RegExp, String } from 'effect';

/**
 * How many line numbers a message lists before it says how many more there are.
 */
const LISTED_LINES = 5;

/**
 * A pattern that finds a name as a word of its own, in any case: not inside a longer word or number, while a hyphen,
 * a slash or an underscore around it still separates it (`studio-lint`, `@studio/ui` and `STUDIO_LINT` name `studio`).
 */
export const wordPattern = (name: string): globalThis.RegExp => {
  return new globalThis.RegExp(`(?<![a-z0-9])${RegExp.escape(name)}(?![a-z0-9])`, 'iu');
};

/**
 * The numbers, from 1, of the lines of a text that a test accepts.
 */
export const matchingLines = (text: string, matches: Predicate.Predicate<string>): readonly number[] => {
  return pipe(
    text,
    String.split('\n'),
    Array.flatMap((line, index) => {
      if (!matches(line)) {
        return [];
      }

      return [index + 1];
    }),
  );
};

/**
 * The location a message names: the file and its first lines, and how many more there are.
 */
export const fileLines = (file: string, lines: readonly number[]): string => {
  const listed = pipe(
    lines,
    Array.take(LISTED_LINES),
    Array.map((line) => {
      return `${line}`;
    }),
    Array.join(','),
  );

  const more = lines.length - LISTED_LINES;

  if (more <= 0) {
    return `${file}:${listed}`;
  }

  return `${file}:${listed} and ${more} more lines`;
};
