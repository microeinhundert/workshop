import { Array, pipe, type Predicate, RegExp, String } from 'effect';

/**
 * How many line numbers a message lists before it says how many more there are.
 */
const LISTED_LINES = 5;

/**
 * A pattern that finds a name as a word of its own, in any case: not inside a longer word or number, while a hyphen,
 * a slash or an underscore around it still separates it (`atlas-ui`, `@acme/atlas` and `ATLAS_RULES` name `atlas`).
 */
export const wordPattern = (name: string): globalThis.RegExp => {
  return new globalThis.RegExp(`(?<![a-z0-9])${RegExp.escape(name)}(?![a-z0-9])`, 'iu');
};

/**
 * A word or digit, or a hyphen or underscore that joins one to the next: what continues a name.
 */
const NAME_CHARACTER = '[A-Za-z0-9_-]';

/**
 * A character class that matches nothing, so a lookaround on it always holds.
 */
const NOTHING = '[^\\s\\S]';

/**
 * A pattern that finds a name exactly, in its case, as a whole token: an edge of the name that is a word character is
 * not continued by another name character, so the retired `old-lint` is found in `old-lint .` but not in
 * `old-lint-rules`, and `@old/` is found before any package name.
 */
export const tokenPattern = (name: string): globalThis.RegExp => {
  const before = /^\w/u.test(name) ? NAME_CHARACTER : NOTHING;
  const after = /\w$/u.test(name) ? NAME_CHARACTER : NOTHING;

  return new globalThis.RegExp(`(?<!${before})${RegExp.escape(name)}(?!${after})`, 'u');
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
