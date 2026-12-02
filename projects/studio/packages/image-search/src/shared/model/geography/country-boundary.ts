import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import type { GeoRing } from '#src/shared/model/geography/point-in-polygon.ts';

/**
 * One country's simplified boundary as the data files write it: its ISO alpha-3 code and a ring for the mainland and
 * one for each island or separated territory that belongs to it (the Canary Islands to Spain, Corsica to France,
 * Madeira to Portugal). Its alpha-2 code is its key in the table, and its name is in `country-names.ts`.
 */
export interface CountryDefinition {
  readonly alpha3: string;
  readonly rings: readonly GeoRing[];
}

/**
 * One country's simplified boundary with its ISO alpha-2 code and its English name.
 */
export interface CountryBoundary extends CountryDefinition {
  readonly alpha2: CountryCode;
  readonly name: string;
}
