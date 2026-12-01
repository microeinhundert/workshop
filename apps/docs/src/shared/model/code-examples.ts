import { Array, Option, pipe, String } from 'effect';

/**
 * The opening fence of a fenced code block and its language.
 */
const FENCE_LANGUAGE = /^`{3,}(?<language>[A-Za-z]+)/gmu;

/**
 * An `<include>` of fumadocs: the path of the file a page embeds, as a code block for a code file.
 */
const INCLUDE = /<include[^>]*>(?<file>[^<]+)<\/include>/gu;

/**
 * The languages of code a page must not write inline: TypeScript, JavaScript and JSON, which a page embeds from a
 * file the type check covers instead.
 */
const CHECKED_LANGUAGES = ['javascript', 'js', 'json', 'jsonc', 'jsx', 'ts', 'tsx', 'typescript'];

/**
 * The values of a named group of every match of a pattern in a text.
 */
const groupValues = (text: string, pattern: RegExp, group: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.[group]));
    }),
  );
};

/**
 * The languages of the code blocks a page writes inline that a type check would have to cover: each must come from a
 * file with `<include>` instead, so the examples are type-checked.
 */
export const inlineCheckedExamples = (text: string): readonly string[] => {
  return Array.filter(groupValues(text, FENCE_LANGUAGE, 'language'), (language) => {
    return Array.contains(CHECKED_LANGUAGES, String.toLowerCase(language));
  });
};

/**
 * The files a page embeds with `<include>`, as it names them, relative to the page.
 */
export const includedFiles = (text: string): readonly string[] => {
  return Array.map(groupValues(text, INCLUDE, 'file'), String.trim);
};
