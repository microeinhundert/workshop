import { Array, type Option } from 'effect';

import { CENTRAL_EUROPE_BOUNDARIES } from '#src/shared/model/geography/central-europe-boundaries.ts';
import type { CountryBoundary } from '#src/shared/model/geography/country-boundary.ts';
import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import { SOUTHEAST_EUROPE_BOUNDARIES } from '#src/shared/model/geography/southeast-europe-boundaries.ts';
import { SOUTHWEST_EUROPE_BOUNDARIES } from '#src/shared/model/geography/southwest-europe-boundaries.ts';

/**
 * Every bundled boundary, in the order a point is tried against them: the first that holds it names its country.
 */
export const COUNTRY_BOUNDARIES: readonly CountryBoundary[] = [...CENTRAL_EUROPE_BOUNDARIES, ...SOUTHWEST_EUROPE_BOUNDARIES, ...SOUTHEAST_EUROPE_BOUNDARIES];

/**
 * The bundled boundary of a country; every country code has one.
 */
export const boundaryOf = (code: CountryCode): Option.Option<CountryBoundary> => {
  return Array.findFirst(COUNTRY_BOUNDARIES, (boundary) => {
    return boundary.alpha2 === code;
  });
};
