import { Array, HashSet, pipe, String } from 'effect';
import { bundledLanguagesInfo } from 'shiki';

/**
 * The language of a block that holds prose or plain output, such as the message the agent reads: Shiki shows it as
 * written, with no token colours.
 */
const PLAIN_TEXT_LANGUAGE = 'text';

/**
 * The languages fumadocs turns into something else before highlighting: an `npm` block (or `package-install`) becomes
 * the install tabs of each package manager.
 */
const PACKAGE_MANAGER_LANGUAGES = ['npm', 'package-install'];

/**
 * Every language a code block of the docs may name: Shiki's bundled languages by id and alias, plain text, and the
 * package manager blocks.
 */
const KNOWN_LANGUAGES: HashSet.HashSet<string> = HashSet.fromIterable([
  ...Array.flatMap(bundledLanguagesInfo, (language) => {
    return [language.id, ...(language.aliases ?? [])];
  }),
  PLAIN_TEXT_LANGUAGE,
  ...PACKAGE_MANAGER_LANGUAGES,
]);

/**
 * Whether a code block names a language the docs know: one Shiki highlights, plain text, or a package manager block.
 * An empty or unknown one is not.
 */
export const isKnownLanguage = (language: string) => {
  return HashSet.has(KNOWN_LANGUAGES, String.toLowerCase(language));
};

/**
 * The language a code block's info string names: its first word, up to any meta (`ts title="x"`), empty for none.
 */
export const infoLanguage = (info: string) => {
  return pipe(String.trim(info), String.split(/[\s{]/u), Array.headNonEmpty);
};
