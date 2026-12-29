import { Array, Function, Option, Order, pipe, Predicate, Result, String } from 'effect';

import { ESCAPE_END, isAscii, looselyWritten } from '#src/features/reports/lib/loose-text.ts';

/**
 * The fewest letters of a name in ASCII that is looked for: one letter is a word of its own too often.
 */
const FEWEST_LETTERS = 2;

/**
 * The names a machine has where it has none of its own.
 */
const NAMELESS: readonly string[] = ['', 'localhost'];

/**
 * The beginning of a name: no letter or digit before it, but for those that end an escape.
 */
const NAME_START = String.String.raw`(?:(?<![\p{L}\p{N}])|${ESCAPE_END})`;

/**
 * The end of a name, where no letter or digit goes on.
 */
export const NAME_END = String.String.raw`(?![\p{L}\p{M}\p{N}])`;

/**
 * The words of a text, without what stands between them.
 */
const wordsOf = (text: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(/[\p{L}\p{M}\p{N}]+/gu),
    Array.fromIterable,
    Array.map(([word]) => {
      return word;
    }),
  );
};

/**
 * Whether a part of a name says anything of whose it is: a number or a sign stands in too many other texts.
 */
export const hasLetter: Predicate.Predicate<string> = (text) => {
  return /\p{L}/u.test(text);
};

/**
 * A person's whole name, each part of it, the words of each, and the
 * words joined, as in the name of an account; no part without a letter.
 */
export const namesOfPerson = (whole: string): readonly string[] => {
  const parts = pipe(
    whole,
    String.trim,
    String.split(/\s+/u),
    Array.flatMap((part) => {
      const words = wordsOf(part);

      return [part, Array.join(words, ''), ...words];
    }),
  );

  return Array.filter([whole, Array.join(wordsOf(whole), ''), ...parts], hasLetter);
};

/**
 * A name in every form it is written in: its accents as part of their letters and behind
 * them, both of which paths use, none, as in the name of a machine or an account, and
 * `ue` for `ü`. An apostrophe is the typewriter's, since the pattern takes any for it.
 */
const formsOf = (name: string): readonly string[] => {
  const plain = String.replaceAll(name, /[’‘ʼ]/gu, "'");

  if (isAscii(plain)) {
    return [plain];
  }

  const apart = pipe(plain, String.normalize('NFD'));
  const bare = String.replaceAll(apart, /[\u0300-\u036F]/gu, '');
  const spelled = pipe(apart, String.replaceAll('\u0308', 'e'), String.replaceAll(/[\u0300-\u036F]/gu, ''), String.replaceAll('ß', 'ss'));

  return [pipe(plain, String.normalize('NFC')), apart, bare, spelled];
};

/**
 * Whether a name is long enough to be told from any other word, or stands in a script in which one character is.
 */
const isLookedFor = pipe(
  Predicate.not(isAscii),
  Predicate.or((name: string) => {
    return name.length >= FEWEST_LETTERS;
  }),
);

/**
 * The pattern of a name that is found as a word. One of two letters is found only in
 * capitals and small letters as it is given, since it is a word of its own too often.
 */
const wordPattern = (name: string) => {
  if (name.length === FEWEST_LETTERS) {
    return `(?-i:${looselyWritten(name)})`;
  }

  return looselyWritten(name);
};

/**
 * What finds the names in a text, however they are written, by the rule the Stage has too (`TextCleaner.h`), none
 * where there is no name to look for. A name with a letter outside ASCII is found wherever it stands, since many
 * scripts put no space between words, and any other as a word, with an s behind it, as in the genitive, or a number.
 * The longest is looked for first, so that a name within another is found after it.
 */
export const namesPattern = (names: readonly string[]): Option.Option<string> => {
  const looked = pipe(Array.difference(names, NAMELESS), Array.flatMap(formsOf), Array.filter(isLookedFor), Array.dedupe, Array.sortWith(String.length, Order.flip(Order.Number)));

  const [asWords, anywhere] = Array.partition(looked, Result.liftPredicate(isAscii, Function.identity<string>));
  const parts = Array.map(anywhere, looselyWritten);

  if (Array.isReadonlyArrayNonEmpty(asWords)) {
    const words = Array.join(Array.map(asWords, wordPattern), '|');

    return Option.some(Array.join([...parts, String.String.raw`${NAME_START}(?:${words})s?\d*${NAME_END}`], '|'));
  }

  return Option.liftPredicate(Array.join(parts, '|'), String.isNonEmpty);
};
