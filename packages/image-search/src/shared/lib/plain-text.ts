import { Array, Function, Number, Option, pipe, String } from 'effect';

/**
 * Script and style elements with the code they hold, which are no text of the value.
 */
const EXECUTABLE_ELEMENTS = /<(script|style)\b.*?<\/\1\s*>/gisu;

/**
 * Markup a metadata value may hold.
 */
const MARKUP = /<[^>]*>/gu;

/**
 * Runs of whitespace, which plain text writes as one space.
 */
const WHITESPACE = /\s+/gu;

/**
 * A numeric character reference: decimal (`&#39;`) or hexadecimal (`&#x27;`), whose digits are the first group.
 */
const NUMERIC_REFERENCE = /&#(\d{1,7}|[xX][\da-fA-F]{1,6});/gu;

/**
 * The digits of a hexadecimal reference start with its `x`, which a number reads as `0x`.
 */
const HEXADECIMAL_PREFIX = /^x/iu;

/**
 * The named character references a provider writes in its text, and the characters they stand for; `&amp;` is the last,
 * so a reference it spells out is not resolved twice.
 */
const NAMED_REFERENCES: readonly (readonly [string, string])[] = [
  ['&quot;', '"'],
  ['&apos;', "'"],
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&nbsp;', ' '],
  ['&copy;', '\u00A9'],
  ['&eacute;', '\u00E9'],
  ['&egrave;', '\u00E8'],
  ['&auml;', '\u00E4'],
  ['&ouml;', '\u00F6'],
  ['&uuml;', '\u00FC'],
  ['&Auml;', '\u00C4'],
  ['&Ouml;', '\u00D6'],
  ['&Uuml;', '\u00DC'],
  ['&szlig;', '\u00DF'],
  ['&ndash;', '\u2013'],
  ['&mdash;', '\u2014'],
  ['&lsquo;', '\u2018'],
  ['&rsquo;', '\u2019'],
  ['&ldquo;', '\u201C'],
  ['&rdquo;', '\u201D'],
  ['&laquo;', '\u00AB'],
  ['&raquo;', '\u00BB'],
  ['&hellip;', '\u2026'],
  ['&amp;', '&'],
];

/**
 * The highest code point of Unicode.
 */
const MAX_CODE_POINT = 0x10_ff_ff;

/**
 * Whether a code point is a character: zero, a surrogate and a number past Unicode are none.
 */
const isCharacter = (codePoint: number) => {
  const isSurrogate = Number.between(codePoint, {
    maximum: 0xdf_ff,
    minimum: 0xd8_00,
  });

  return (
    Number.between(codePoint, {
      maximum: MAX_CODE_POINT,
      minimum: 1,
    }) && !isSurrogate
  );
};

/**
 * The character a numeric reference's digits stand for, when they stand for one.
 */
const characterOf = (digits: string) => {
  return pipe(
    Number.parse(pipe(digits, String.replace(HEXADECIMAL_PREFIX, '0x'))),
    Option.filter(isCharacter),
    Option.map((codePoint) => {
      return globalThis.String.fromCodePoint(codePoint);
    }),
  );
};

/**
 * The text with its numeric character references resolved; a reference that names no character stays as written.
 */
const withNumericReferences = (text: string) => {
  const references = pipe(
    text,
    String.matchAll(NUMERIC_REFERENCE),
    Array.fromIterable,
    Array.map((match) => {
      return {
        character: characterOf(match[1] ?? ''),
        written: match[0],
      };
    }),
  );

  return Array.reduce(references, text, (resolved, { character, written }) => {
    return Option.match(character, {
      onNone: Function.constant(resolved),
      onSome: (found) => {
        return pipe(resolved, String.replaceAll(written, found));
      },
    });
  });
};

/**
 * The text with its named character references resolved.
 */
const withNamedReferences = (text: string) => {
  return Array.reduce(NAMED_REFERENCES, text, (resolved, [reference, character]) => {
    return pipe(resolved, String.replaceAll(reference, character));
  });
};

/**
 * A provider's markup as plain text: its script and style elements and its markup removed, its character references
 * resolved and its whitespace collapsed. The provider's HTML never reaches the domain.
 */
export const plainText = (markup: string) => {
  const unmarked = pipe(markup, String.replaceAll(EXECUTABLE_ELEMENTS, ''), String.replaceAll(MARKUP, ''));

  return pipe(unmarked, withNumericReferences, withNamedReferences, String.replaceAll(WHITESPACE, ' '), String.trim);
};
