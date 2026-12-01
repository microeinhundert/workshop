import { Array, Function, Option, pipe, RegExp } from 'effect';

import { COUNTRY_BOUNDARIES } from '#src/shared/model/geography/country-boundaries.ts';
import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import type { PlaceId } from '#src/shared/model/geography/place-id.ts';
import { PLACES } from '#src/shared/model/geography/places.ts';

/**
 * What words name: a country, a shortcut place, or both (a shortcut place that lies in a country).
 */
export interface PlaceMention {
  readonly country?: CountryCode;
  readonly place?: PlaceId;
}

/**
 * Whether a text names a place, as a whole word or words in any case (`Spain` in `Beaches of Spain`, not in
 * `Spainful`).
 */
const isNamed = (texts: readonly string[], name: string) => {
  const words = new RegExp.RegExp(`\\b${RegExp.escape(name)}\\b`, 'iu');

  return Array.some(texts, (text) => {
    return words.test(text);
  });
};

/**
 * The shortcut place the texts name, the first of the catalogue's order.
 */
const placeNamed = (texts: readonly string[]): Option.Option<PlaceMention> => {
  return pipe(
    Array.findFirst(PLACES, (place) => {
      return isNamed(texts, place.label);
    }),
    Option.map((place) => {
      return {
        ...Option.match(Option.fromUndefinedOr(place.country), {
          onNone: Function.constant({}),
          onSome: (country) => {
            return {
              country,
            };
          },
        }),
        place: place.id,
      };
    }),
  );
};

/**
 * The country the texts name, the first of the bundled boundaries' order.
 */
const countryNamed = (texts: readonly string[]): Option.Option<PlaceMention> => {
  return pipe(
    Array.findFirst(COUNTRY_BOUNDARIES, (boundary) => {
      return isNamed(texts, boundary.name);
    }),
    Option.map((boundary) => {
      return {
        country: boundary.alpha2,
      };
    }),
  );
};

/**
 * The place the texts (a photograph's categories and tags) name: a shortcut place before a country, since it is the
 * more specific. It is a guess from words, never a position: the one thing the finder labels as inferred.
 */
export const placeMentionedIn = (texts: readonly string[]): Option.Option<PlaceMention> => {
  return Option.orElse(placeNamed(texts), () => {
    return countryNamed(texts);
  });
};
