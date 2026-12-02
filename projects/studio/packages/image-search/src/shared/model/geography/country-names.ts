import { LookupTable } from '@microeinhundert/effect-kit';

import type { CountryCode } from '#src/shared/model/geography/country-code.ts';

/**
 * The English name of every bundled country by its ISO alpha-2 code, apart from its boundary, so the browser can name
 * a country without loading the boundaries' coordinates. Its type holds one name for each code of `CountryCode`.
 */
const COUNTRY_NAMES = LookupTable.make<CountryCode, string>({
  AT: 'Austria',
  BE: 'Belgium',
  CH: 'Switzerland',
  CZ: 'Czechia',
  DE: 'Germany',
  DK: 'Denmark',
  ES: 'Spain',
  FR: 'France',
  GB: 'United Kingdom',
  GR: 'Greece',
  HR: 'Croatia',
  HU: 'Hungary',
  IE: 'Ireland',
  IT: 'Italy',
  LU: 'Luxembourg',
  NL: 'Netherlands',
  PL: 'Poland',
  PT: 'Portugal',
  SI: 'Slovenia',
  SK: 'Slovakia',
});

/**
 * The English name of a bundled country.
 */
export const countryNameOf = (code: CountryCode) => {
  return COUNTRY_NAMES.get(code);
};
