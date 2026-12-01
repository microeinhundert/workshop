import type { CountryDefinition } from '#src/shared/model/geography/country-boundary.ts';
import type { CountryCode } from '#src/shared/model/geography/country-code.ts';

/**
 * Simplified boundaries of Croatia and Greece with their islands, and of Great Britain with Northern Ireland and
 * Ireland, each ring as flat longitude and latitude pairs. They are as coarse as the ones of
 * `central-europe-boundaries.ts`: the Croatian ring takes in the islands off its coast, the Greek rings the Ionian,
 * Aegean and Cretan islands as boxes. Northern Ireland is a ring of Great Britain, which is tried before Ireland.
 */
export const SOUTHEAST_EUROPE_BOUNDARIES = {
  GB: {
    alpha3: 'GBR',
    name: 'United Kingdom',
    rings: [
      [
        -5.7, 50.1, -3.4, 50.3, 0.3, 50.75, 1.4, 51.2, 1.7, 52.7, 0.1, 53.6, -0.2, 54.5, -1.5, 55.5, -2, 56, -1.8, 57.5, -3, 57.7, -3.5, 58.6, -5, 58.6, -6.2, 57.5, -5.6, 56, -4.8, 55, -3.1, 54.9, -3.5, 54, -3, 53.4, -4.8, 53.3, -4.2, 52.4, -5.3, 51.8, -3.2,
        51.4, -5, 50.4,
      ],
      [-8.2, 54.1, -6, 54, -5.4, 54.6, -6.1, 55.2, -7.3, 55.3, -8.2, 54.5],
    ],
  },
  GR: {
    alpha3: 'GRC',
    name: 'Greece',
    rings: [
      [20.7, 40.9, 22.9, 41.35, 26.1, 41.35, 24, 40.3, 22.9, 39.3, 24.1, 38.2, 24, 37.6, 23.2, 36.4, 22.4, 36.4, 21.6, 36.8, 21.2, 37.8, 21.4, 38.3, 20.7, 38.9, 20, 39.65],
      [23.4, 35.1, 23.5, 35.6, 26.3, 35.3, 26.3, 35, 24.5, 34.9],
      [19.3, 37.6, 19.3, 39.9, 21, 39.9, 21, 37.6],
      [24.2, 36.3, 24.2, 37.7, 25.8, 37.7, 25.8, 36.3],
      [26.8, 35.8, 26.8, 37.2, 28.3, 37.2, 28.3, 35.8],
      [25.8, 37.5, 25.8, 39.4, 26.9, 39.4, 26.9, 37.5],
      [23, 38.5, 23, 39.4, 24.7, 39.4, 24.7, 38.5],
      [24.4, 39.6, 24.4, 40.8, 25.6, 40.8, 25.6, 39.6],
    ],
  },
  HR: {
    alpha3: 'HRV',
    name: 'Croatia',
    rings: [[13.5, 44.7, 13.55, 45.5, 14.6, 45.4, 15.7, 45.8, 16.6, 46.4, 18.8, 45.9, 19, 45.4, 18, 45.1, 16.5, 45.2, 15.8, 44.8, 16.1, 44.2, 17, 43.5, 17.7, 43, 18.5, 42.4, 17, 42.75, 16, 43.05, 15, 43.7, 14.5, 44.4, 14, 44.7]],
  },
  IE: {
    alpha3: 'IRL',
    name: 'Ireland',
    rings: [[-10.5, 51.4, -6.3, 52.1, -6, 53.7, -6.3, 54.1, -8.5, 54.5, -8.5, 55.2, -10.2, 54.2, -10.2, 52]],
  },
} as const satisfies { readonly [Key in CountryCode]?: CountryDefinition };
