import { Array, Option } from 'effect';

import { COUNTRY_BOUNDARIES } from '#src/shared/model/geography/country-boundaries.ts';
import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import type { GeoPoint } from '#src/shared/model/geography/geo-point.ts';
import { isPointInRing } from '#src/shared/model/geography/point-in-polygon.ts';

/**
 * The country whose bundled boundary holds a point, islands and separated territories included (a coordinate in the
 * Canary Islands is Spain's), or none for a point outside every boundary: the coordinate of a country the package does
 * not bundle, or of the open sea. No geocoding service is called.
 */
export const countryAt = (point: GeoPoint): Option.Option<CountryCode> => {
  return Option.map(
    Array.findFirst(COUNTRY_BOUNDARIES, (boundary) => {
      return Array.some(boundary.rings, (ring) => {
        return isPointInRing(ring, point);
      });
    }),
    (boundary) => {
      return boundary.alpha2;
    },
  );
};
