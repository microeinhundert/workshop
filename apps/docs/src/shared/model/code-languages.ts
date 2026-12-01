import { Array, HashSet, pipe, String } from 'effect';
import { bundledLanguagesInfo } from 'shiki';

import { HARNESS_LANGUAGE } from '#src/shared/model/harness-language.ts';

/**
 * The languages fumadocs turns into something else before highlighting: an `npm` block (or `package-install`) becomes
 * the install tabs of each package manager.
 */
const PACKAGE_MANAGER_LANGUAGES = ['npm', 'package-install'];

/**
 * Every language a code block of the docs may name: Shiki's bundled languages by id and alias, harness-kit's own
 * message language, and the package manager blocks.
 */
const KNOWN_LANGUAGES: HashSet.HashSet<string> = HashSet.fromIterable([
  ...Array.flatMap(bundledLanguagesInfo, (language) => {
    return [language.id, ...(language.aliases ?? [])];
  }),
  HARNESS_LANGUAGE,
  ...PACKAGE_MANAGER_LANGUAGES,
]);

/**
 * Whether the docs highlight a code block of the given language: an empty or unknown one would show as plain text.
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
