import { Array, Option, pipe, Predicate, String } from 'effect';

/**
 * Where a line may end: after a space, after a dash, and after a hyphen between two letters.
 */
const BREAKS = /(?<= )|(?<=[–—])|(?<=\p{L}-)(?=\p{L})/u;

/**
 * The last word of a line that has at least three.
 */
const LAST_OF_MANY = /^(?<rest>.+ .+) (?<word>[^ ]+)$/u;

/**
 * Adds a word to the last line, or begins a line with it where it does not fit there.
 */
const withWord = (lines: readonly string[], word: string, fits: Predicate.Predicate<string>): readonly string[] => {
  return Array.matchRight(lines, {
    onEmpty: () => {
      return [word];
    },
    onNonEmpty: (before, last) => {
      const line = String.concat(last, word);

      if (fits(String.trimEnd(line))) {
        return [...before, line];
      }

      return [...lines, word];
    },
  });
};

/**
 * Breaks a text into lines as a browser does. A word that is too long for a line has one of its own.
 */
export const brokenLines = (text: string, fits: Predicate.Predicate<string>): readonly string[] => {
  return pipe(
    text,
    String.trim,
    String.replaceAll(/\s+/gu, ' '),
    String.split(BREAKS),
    Array.reduce(Array.empty<string>(), (lines: readonly string[], word) => {
      return withWord(lines, word, fits);
    }),
    Array.map(String.trimEnd),
  );
};

/**
 * Moves the last word of a line down to the one word below it, where enough words stay.
 */
const withCompany = (before: string, last: string): readonly string[] => {
  return pipe(
    before,
    String.match(LAST_OF_MANY),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.match({
      onNone: () => {
        return [before, last];
      },
      onSome: ({ rest = '', word = '' }) => {
        return [rest, `${word} ${last}`];
      },
    }),
  );
};

/**
 * Gives a word that stands alone on the last line the one before it.
 */
export const withoutLoneWord = (lines: readonly string[]): readonly string[] => {
  const end = Array.takeRight(lines, 2);

  if (!Predicate.isTupleOf(end, 2)) {
    return lines;
  }

  const [before, last] = end;

  if (String.includes(last, ' ')) {
    return lines;
  }

  return [...Array.dropRight(lines, 2), ...withCompany(before, last)];
};
