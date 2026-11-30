import { Array, pipe, String } from 'effect';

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
 * The character references a provider writes in its text, and the characters they stand for.
 */
const CHARACTER_REFERENCES: readonly (readonly [RegExp, string])[] = [
  [/&quot;/gu, '"'],
  [/&#0?39;/gu, "'"],
  [/&lt;/gu, '<'],
  [/&gt;/gu, '>'],
  [/&nbsp;/gu, ' '],
  [/&amp;/gu, '&'],
];

/**
 * A provider's markup as plain text: its script and style elements and its markup removed, its character references
 * resolved and its whitespace collapsed. The provider's HTML never reaches the domain.
 */
export const plainText = (markup: string) => {
  const unmarked = pipe(markup, String.replaceAll(EXECUTABLE_ELEMENTS, ''), String.replaceAll(MARKUP, ''));

  const text = Array.reduce(CHARACTER_REFERENCES, unmarked, (resolved, [reference, character]) => {
    return pipe(resolved, String.replaceAll(reference, character));
  });

  return pipe(text, String.replaceAll(WHITESPACE, ' '), String.trim);
};
