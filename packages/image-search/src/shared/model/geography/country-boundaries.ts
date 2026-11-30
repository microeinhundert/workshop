import { Array, Number, Option } from 'effect';

import { CENTRAL_EUROPE_BOUNDARIES } from '#src/shared/model/geography/central-europe-boundaries.ts';
import type { CountryBoundary } from '#src/shared/model/geography/country-boundary.ts';
import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import type { GeoBox } from '#src/shared/model/geography/geo-point.ts';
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

/**
 * The longitudes of a boundary's vertices, then its latitudes: a ring is flat pairs, so they alternate.
 */
const coordinatesOf = (boundary: CountryBoundary, offset: number) => {
  return Array.flatMap(boundary.rings, (ring) => {
    return Array.filter(ring, (_, index) => {
      return index % 2 === offset;
    });
  });
};

/**
 * The smallest box that holds a country's boundary, islands and separated territories included: the area a search for
 * the country asks a provider for.
 */
export const boxOfCountry = (code: CountryCode): Option.Option<GeoBox> => {
  return Option.map(boundaryOf(code), (boundary) => {
    const longitudes = coordinatesOf(boundary, 0);
    const latitudes = coordinatesOf(boundary, 1);

    return {
      east: Array.reduce(longitudes, -Infinity, Number.max),
      north: Array.reduce(latitudes, -Infinity, Number.max),
      south: Array.reduce(latitudes, Infinity, Number.min),
      west: Array.reduce(longitudes, Infinity, Number.min),
    };
  });
};
