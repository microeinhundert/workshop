import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import type { GeoRing } from '#src/shared/model/geography/point-in-polygon.ts';

/**
 * One country's simplified boundary: its codes, its English name, and a ring for the mainland and one for each island
 * or separated territory that belongs to it (the Canary Islands to Spain, Corsica to France, Madeira to Portugal).
 */
export interface CountryBoundary {
  readonly alpha2: CountryCode;
  readonly alpha3: string;
  readonly name: string;
  readonly rings: readonly GeoRing[];
}
