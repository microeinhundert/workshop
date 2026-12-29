import { Array, pipe, type Predicate, RegExp, String } from 'effect';
import { Hex } from 'effect/encoding';

/**
 * What ends an escape and may be a letter or a digit, though what comes after it begins anew: a line break in JSON
 * (`\n`, `\u2028`), a colour for a terminal (`ESC[31m`, also written out) or a character an address encodes (`%0A`).
 */
export const ESCAPE_END = String.String.raw`(?<=\\[bfnrt]|\\u[\da-f]{4}|\\x[\da-f]{2}|(?:\x1b|\\u001b|\\x1b)\[[\d:;<=>?]*[ -\/]*[@-~]|%(?:25)*[\da-f]{2})`;

/**
 * The slash of a path, as it is or as an address encodes it.
 */
export const SLASH = '(?:\\/|%(?:25)*2F)';

/**
 * The apostrophes people and programs write one for another: the typewriter's, the two of print and the letter.
 */
const APOSTROPHES: readonly string[] = ["'", '’', '‘', 'ʼ'];

/**
 * Whether a text has no letter with an accent and none of another script.
 */
export const isAscii: Predicate.Predicate<string> = (text) => {
  return /^\p{ASCII}*$/u.test(text);
};

/**
 * Writes the bytes of a text as an address does, however often it was encoded.
 */
const percentEncoded = (text: string) => {
  return String.replaceAll(Hex.encode(text), /../gu, '%(?:25)*$&');
};

/**
 * The characters that count as this one. An encoded letter has no case a
 * pattern could pass over, so a letter outside ASCII is named in both.
 */
const variantsOf = (character: string): readonly string[] => {
  if (Array.contains(APOSTROPHES, character)) {
    return APOSTROPHES;
  }

  if (isAscii(character)) {
    return [character];
  }

  return Array.dedupe([character, String.toLowerCase(character), String.toUpperCase(character)]);
};

/**
 * The pattern of one character, as it is or as an address encodes it.
 */
const characterPattern = (character: string) => {
  const written = Array.flatMap(variantsOf(character), (variant) => {
    return [RegExp.escape(variant), percentEncoded(variant)];
  });

  return `(?:${Array.join(written, '|')})`;
};

/**
 * The pattern of a text whose characters may each be encoded, as the parts of a path in an address are.
 */
export const looselyWritten = (text: string): string => {
  return pipe(Array.fromIterable(text), Array.map(characterPattern), Array.join(''));
};
