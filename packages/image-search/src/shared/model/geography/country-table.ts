import { LookupTable } from '@microeinhundert/effect-kit';

import { CENTRAL_EUROPE_BOUNDARIES } from '#src/shared/model/geography/central-europe-boundaries.ts';
import type { CountryDefinition } from '#src/shared/model/geography/country-boundary.ts';
import type { CountryCode } from '#src/shared/model/geography/country-code.ts';
import { SOUTHEAST_EUROPE_BOUNDARIES } from '#src/shared/model/geography/southeast-europe-boundaries.ts';
import { SOUTHWEST_EUROPE_BOUNDARIES } from '#src/shared/model/geography/southwest-europe-boundaries.ts';

/**
 * Every bundled boundary by its ISO alpha-2 country code. Its type holds one boundary for each code of `CountryCode` and
 * no other, so a missing or an extra country does not compile.
 */
export const COUNTRY_TABLE = LookupTable.make<CountryCode, CountryDefinition>({
  ...CENTRAL_EUROPE_BOUNDARIES,
  ...SOUTHWEST_EUROPE_BOUNDARIES,
  ...SOUTHEAST_EUROPE_BOUNDARIES,
});
