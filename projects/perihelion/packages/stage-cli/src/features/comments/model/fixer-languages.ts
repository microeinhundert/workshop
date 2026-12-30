import type { SourceLanguage } from '#src/features/sources/model/source-language.ts';

/**
 * Whether the fixer writes the comments of a language. Those of C# are a person's to write: what a compiler takes for a
 * comment there hangs on strings that hold code in their braces and on what an `#if` skips, which only it can tell.
 */
export const hasFixer = (language: SourceLanguage) => {
  return language !== 'csharp';
};
