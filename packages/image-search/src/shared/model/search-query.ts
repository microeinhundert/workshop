import { Array, Option, pipe, String } from 'effect';

import { type Scene, sceneSynonyms } from '#src/shared/model/scene.ts';

/**
 * The place every search holds to: Germany.
 */
const PLACE = 'Germany';

/**
 * What a person asked for in words: a scene preset, free text, or both.
 */
export interface SearchWords {
  readonly scene?: Scene;
  readonly text?: string;
}

/**
 * The synonyms as one CirrusSearch group: each one quoted, OR-ed.
 */
const anyOf = (synonyms: readonly string[]) => {
  return `(${Array.join(
    Array.map(synonyms, (synonym) => {
      return `"${synonym}"`;
    }),
    ' OR ',
  )})`;
};

/**
 * The words of a search for a provider that reads CirrusSearch syntax: the place, then the scene's German and English
 * synonyms OR-ed, then the free text as typed. The terms are ANDed, so a preset and free text narrow each other, and
 * clearing either leaves the other's results. The capture date is no search term: it is judged on every candidate.
 */
export const searchQueryOf = (words: SearchWords): string => {
  const scene = pipe(Option.fromUndefinedOr(words.scene), Option.map(sceneSynonyms), Option.map(anyOf));

  const text = pipe(Option.fromUndefinedOr(words.text), Option.map(String.trim), Option.filter(String.isNonEmpty));

  return Array.join([PLACE, ...Option.toArray(scene), ...Option.toArray(text)], ' ');
};
