import { Array, Option, Record } from 'effect';

import type { CountryBoundary, CountryDefinition } from '#src/shared/model/geography/country-boundary.ts';
import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import { COUNTRY_TABLE } from '#src/shared/model/geography/country-table.ts';

/**
 * The boundary table as a dictionary read by any country code.
 */
const DEFINITIONS: { readonly [Key in string]: CountryDefinition } = COUNTRY_TABLE;

/**
 * The countries in the order a point is tried against their boundaries: the first that holds it names its country. A
 * country that borders smaller ones comes after them, since they overlap it along the border.
 */
export const COUNTRY_ORDER: readonly CountryCode[] = ['LU', 'CH', 'AT', 'NL', 'BE', 'SI', 'SK', 'HU', 'CZ', 'DK', 'PL', 'DE', 'FR', 'ES', 'PT', 'IT', 'HR', 'GR', 'GB', 'IE'];

/**
 * Every bundled boundary, in the order a point is tried against them.
 */
export const COUNTRY_BOUNDARIES: readonly CountryBoundary[] = Array.getSomes(
  Array.map(COUNTRY_ORDER, (code) => {
    return Option.map(Record.get(DEFINITIONS, code), (definition) => {
      return {
        ...definition,
        alpha2: code,
      };
    });
  }),
);

/**
 * The bundled boundary of a country.
 */
export const boundaryOf = (code: CountryCode): Option.Option<CountryBoundary> => {
  return Array.findFirst(COUNTRY_BOUNDARIES, (boundary) => {
    return boundary.alpha2 === code;
  });
};
