import { Array } from 'effect';

import type { CountryBoundary } from '#src/shared/model/geography/country-boundary.ts';
import { type CountryCode, CountryCodeSchema } from '#src/shared/model/geography/country-code.ts';
import { countryNameOf } from '#src/shared/model/geography/country-names.ts';
import { COUNTRY_TABLE } from '#src/shared/model/geography/country-table.ts';

/**
 * The bundled boundary of a country, with its name.
 */
export const boundaryOf = (code: CountryCode): CountryBoundary => {
  return {
    ...COUNTRY_TABLE.get(code),
    alpha2: code,
    name: countryNameOf(code),
  };
};

/**
 * Every bundled boundary, in the order a point is tried against them.
 */
export const COUNTRY_BOUNDARIES: readonly CountryBoundary[] = Array.map(CountryCodeSchema.literals, boundaryOf);
