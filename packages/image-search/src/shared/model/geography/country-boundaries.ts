import { LookupTable } from '@studio/effect-kit';
import { Array, type Option } from 'effect';

import type { CountryBoundary } from '#src/shared/model/geography/country-boundary.ts';
import { type CountryCode, CountryCodeSchema } from '#src/shared/model/geography/country-code.ts';
import { COUNTRY_TABLE } from '#src/shared/model/geography/country-table.ts';

/**
 * The countries in the order a point is tried against their boundaries: the first that holds it names its country. A
 * country that borders smaller ones comes after them, since they overlap it along the border.
 */
export const COUNTRY_ORDER = CountryCodeSchema.literals;

/**
 * Every bundled boundary, in the order a point is tried against them.
 */
export const COUNTRY_BOUNDARIES: readonly CountryBoundary[] = Array.map(COUNTRY_ORDER, (code) => {
  return {
    ...LookupTable.get(COUNTRY_TABLE, code),
    alpha2: code,
  };
});

/**
 * The bundled boundary of a country.
 */
export const boundaryOf = (code: CountryCode): Option.Option<CountryBoundary> => {
  return Array.findFirst(COUNTRY_BOUNDARIES, (boundary) => {
    return boundary.alpha2 === code;
  });
};
