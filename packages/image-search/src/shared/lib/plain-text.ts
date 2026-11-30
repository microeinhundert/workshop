import { LookupTable } from '@studio/effect-kit';
import { Array, Function, Number, Option, pipe, String } from 'effect';

/**
 * Script and style elements with the code they hold, which are no text of the value. An element never closed runs to the
 * end of the value, as a browser reads it, so the first one consumes the rest and the search stays linear.
 */
const EXECUTABLE_ELEMENTS = /<(script|style)\b(?:.*?<\/\1\s*>|.*)/gisu;

/**
 * Markup a metadata value may hold: a tag holds no `<`, so a `<` that is never closed ends where the next one starts and
 * the search stays linear.
 */
const MARKUP = /<[^<>]*>/gu;

/**
 * Runs of whitespace, which plain text writes as one space.
 */
const WHITESPACE = /\s+/gu;

/**
 * A character reference: decimal (`&#39;`), hexadecimal (`&#x27;`) or named (`&amp;`), whose body is the first group.
 */
const CHARACTER_REFERENCE = /&(#\d{1,7}|#[xX][\da-fA-F]{1,6}|[a-zA-Z][a-zA-Z\d]*);/gu;

/**
 * The named character references a provider writes in its text, and the characters they stand for.
 */
const NAMED_REFERENCES = LookupTable.make({
  amp: '&',
  apos: "'",
  Auml: 'Ä',
  auml: 'ä',
  copy: '©',
  eacute: 'é',
  egrave: 'è',
  gt: '>',
  hellip: '…',
  laquo: '«',
  ldquo: '“',
  lsquo: '‘',
  lt: '<',
  mdash: '—',
  nbsp: ' ',
  ndash: '–',
  Ouml: 'Ö',
  ouml: 'ö',
  quot: '"',
  raquo: '»',
  rdquo: '”',
  rsquo: '’',
  szlig: 'ß',
  Uuml: 'Ü',
  uuml: 'ü',
});

/**
 * The highest code point of Unicode.
 */
const MAX_CODE_POINT = 0x10_ff_ff;

/**
 * The digits of a hexadecimal reference start with its `x`, which a number reads as `0x`.
 */
const HEXADECIMAL_PREFIX = /^#x/iu;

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
 * The character a numeric reference's body (`#39`, `#x27`) stands for, when it stands for one.
 */
const numericCharacter = (body: string) => {
  return pipe(
    Number.parse(pipe(body, String.replace(HEXADECIMAL_PREFIX, '0x'), String.replace(/^#/u, ''))),
    Option.filter(isCharacter),
    Option.map((codePoint) => {
      return globalThis.String.fromCodePoint(codePoint);
    }),
  );
};

/**
 * The character a reference's body stands for, or none when it names no character.
 */
const characterOf = (body: string) => {
  if (pipe(body, String.startsWith('#'))) {
    return numericCharacter(body);
  }

  return LookupTable.lookup(NAMED_REFERENCES, body);
};

/**
 * What the text read so far resolved to, and where in the original it stopped.
 */
interface Resolved {
  readonly end: number;
  readonly text: string;
}

/**
 * The text with its character references resolved in one pass, so a reference that spells another (`&#38;lt;`, `&amp;lt;`)
 * resolves once and stays `&lt;`; a reference that names no character stays as written.
 */
const withResolvedReferences = (text: string) => {
  const matches = pipe(text, String.matchAll(CHARACTER_REFERENCE), Array.fromIterable);

  const initial: Resolved = {
    end: 0,
    text: '',
  };

  const resolved = Array.reduce(matches, initial, (read, match) => {
    const start = match.index ?? 0;
    const character = Option.getOrElse(characterOf(match[1] ?? ''), Function.constant(match[0]));

    return {
      end: start + match[0].length,
      text: pipe(read.text, String.concat(pipe(text, String.slice(read.end, start))), String.concat(character)),
    };
  });

  return pipe(resolved.text, String.concat(pipe(text, String.slice(resolved.end))));
};

/**
 * A provider's markup as plain text: its script and style elements and its markup removed, its character references
 * resolved and its whitespace collapsed. The provider's HTML never reaches the domain.
 */
export const plainText = (markup: string) => {
  const unmarked = pipe(markup, String.replaceAll(EXECUTABLE_ELEMENTS, ''), String.replaceAll(MARKUP, ''));

  return pipe(unmarked, withResolvedReferences, String.replaceAll(WHITESPACE, ' '), String.trim);
};
