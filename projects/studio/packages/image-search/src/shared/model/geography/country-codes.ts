import { Array, Option, pipe, String } from 'effect';

import { COUNTRY_BOUNDARIES } from '#src/shared/model/geography/country-boundaries.ts';
import type { CountryCode } from '#src/shared/model/geography/country-code.ts';

/**
 * The country a written ISO 3166-1 code names, in alpha-2 (`DE`) or alpha-3 (`DEU`) form, in any case: the code a
 * photograph's own metadata gives for where it was taken. None for a country the package does not bundle.
 */
export const countryOfCode = (code: string): Option.Option<CountryCode> => {
  const wanted = pipe(code, String.trim, String.toUpperCase);

  return Option.map(
    Array.findFirst(COUNTRY_BOUNDARIES, (boundary) => {
      return boundary.alpha2 === wanted || boundary.alpha3 === wanted;
    }),
    (boundary) => {
      return boundary.alpha2;
    },
  );
};
