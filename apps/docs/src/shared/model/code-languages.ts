import { isSupportedLanguage } from '@pierre/highlights';
import { Array, pipe, String } from 'effect';

/**
 * The languages fumadocs turns into something else before highlighting: an `npm` block (or `package-install`) becomes
 * the install tabs of each package manager.
 */
const PACKAGE_MANAGER_LANGUAGES = ['npm', 'package-install'];

/**
 * Whether a code block names a language the docs know: one that Highlights, which fumadocs colours the code with,
 * reads by its name or an alias, plain text among them, or a package manager block. An empty or unknown one is not.
 */
export const isKnownLanguage = (language: string) => {
  return isSupportedLanguage(language) || Array.contains(PACKAGE_MANAGER_LANGUAGES, String.toLowerCase(language));
};

/**
 * The language a code block's info string names: its first word, up to any meta (`ts title="x"`), empty for none.
 */
export const infoLanguage = (info: string) => {
  return pipe(String.trim(info), String.split(/[\s{]/u), Array.headNonEmpty);
};
