import { Array, Function, Option, pipe, String } from 'effect';

import { boundaryOf } from '#src/shared/model/geography/country-boundaries.ts';
import { circleAround } from '#src/shared/model/geography/geo-circle.ts';
import { placeOf } from '#src/shared/model/geography/places.ts';
import type { LocationTarget } from '#src/shared/model/location-filter.ts';
import { type Scene, sceneSynonyms } from '#src/shared/model/scene.ts';

/**
 * The place a search holds to when no place or country is chosen: Germany.
 */
const DEFAULT_PLACE = 'Germany';

/**
 * What a person asked for in words: a scene preset, free text, or both, and the place or country they chose.
 */
export interface SearchWords extends LocationTarget {
  readonly scene?: Scene;
  readonly text?: string;
}

/**
 * The name of the place a search is about: the chosen place's, else the chosen country's, else Germany.
 */
export const placeNameOf = (target: LocationTarget) => {
  const place = Option.flatMap(Option.fromUndefinedOr(target.place), placeOf);
  const country = Option.flatMap(Option.fromUndefinedOr(target.country), boundaryOf);

  return place.pipe(
    Option.map((found) => {
      return found.label;
    }),
    Option.orElse(() => {
      return Option.map(country, (found) => {
        return found.name;
      });
    }),
    Option.getOrElse(Function.constant(DEFAULT_PLACE)),
  );
};

/**
 * The place term of a search: the name of its place. A name of several words is quoted, so a provider searches it as a
 * phrase.
 */
const placeTermOf = (target: LocationTarget) => {
  const name = placeNameOf(target);

  if (!pipe(name, String.includes(' '))) {
    return name;
  }

  return `"${name}"`;
};

/**
 * The `nearcoord:` term of a chosen place, CirrusSearch's keyword for files with a coordinate within a radius
 * (`nearcoord:<radius>km,<lat>,<lon>`): the circle that covers the place's box, so a shortcut narrows the provider's own
 * results and they keep their continuation. None without a place.
 */
const nearTermOf = (target: LocationTarget) => {
  return pipe(
    Option.fromUndefinedOr(target.place),
    Option.flatMap(placeOf),
    Option.map((place) => {
      const { lat, lon, radiusKm } = circleAround(place.box);

      return `nearcoord:${radiusKm}km,${lat},${lon}`;
    }),
  );
};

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
 * The words of a search for a provider that reads CirrusSearch syntax: the place term (`placeTermOf`) and, for a place,
 * its `nearcoord:` term, then the scene's German and English synonyms OR-ed, then the free text as typed. The terms are
 * ANDed, so a preset and free text narrow each other, and clearing either leaves the other's results. The capture date
 * is no search term: it is judged on every candidate.
 */
export const searchQueryOf = (words: SearchWords): string => {
  const scene = pipe(Option.fromUndefinedOr(words.scene), Option.map(sceneSynonyms), Option.map(anyOf));

  const text = pipe(Option.fromUndefinedOr(words.text), Option.map(String.trim), Option.filter(String.isNonEmpty));

  return Array.join([placeTermOf(words), ...Option.toArray(nearTermOf(words)), ...Option.toArray(scene), ...Option.toArray(text)], ' ');
};
