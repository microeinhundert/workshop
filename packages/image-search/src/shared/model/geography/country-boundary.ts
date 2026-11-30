import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import type { GeoRing } from '#src/shared/model/geography/point-in-polygon.ts';

/**
 * One country's simplified boundary as the data files write it: its ISO alpha-3 code, its English name, and a ring for
 * the mainland and one for each island or separated territory that belongs to it (the Canary Islands to Spain, Corsica
 * to France, Madeira to Portugal). Its alpha-2 code is its key in the table.
 */
export interface CountryDefinition {
  readonly alpha3: string;
  readonly name: string;
  readonly rings: readonly GeoRing[];
}

/**
 * One country's simplified boundary with its ISO alpha-2 code.
 */
export interface CountryBoundary extends CountryDefinition {
  readonly alpha2: CountryCode;
}
