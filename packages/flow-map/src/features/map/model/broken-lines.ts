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
 * What fits on a line, and the lines a part takes that begins one.
 */
interface LineRules {
  readonly begin: (part: string) => readonly string[];
  readonly fits: Predicate.Predicate<string>;
}

/**
 * Adds a part of a text to the last line, or begins a line with it where it does not fit there.
 */
const withPart = (lines: readonly string[], part: string, { begin, fits }: LineRules): readonly string[] => {
  return Array.matchRight(lines, {
    onEmpty: () => {
      return begin(part);
    },
    onNonEmpty: (before, last) => {
      const line = String.concat(last, part);

      if (fits(String.trimEnd(line))) {
        return [...before, line];
      }

      return [...lines, ...begin(part)];
    },
  });
};

/**
 * A word that begins a line, broken between two letters where it is too long for one.
 */
const wordLines = (word: string, fits: Predicate.Predicate<string>): readonly string[] => {
  if (fits(String.trimEnd(word))) {
    return [word];
  }

  return Array.reduce(Array.fromIterable(word), Array.empty<string>(), (lines: readonly string[], letter) => {
    return withPart(lines, letter, {
      begin: Array.of,
      fits,
    });
  });
};

/**
 * Breaks a text into lines as a browser does, inside a word only where that is too long for a line of its own.
 */
export const brokenLines = (text: string, fits: Predicate.Predicate<string>): readonly string[] => {
  return pipe(
    text,
    String.trim,
    String.replaceAll(/\s+/gu, ' '),
    String.split(BREAKS),
    Array.reduce(Array.empty<string>(), (lines: readonly string[], word) => {
      return withPart(lines, word, {
        begin: (start) => {
          return wordLines(start, fits);
        },
        fits,
      });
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
