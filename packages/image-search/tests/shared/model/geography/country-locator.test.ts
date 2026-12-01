import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { COUNTRY_BOUNDARIES } from '#src/shared/model/geography/country-boundaries.ts';
import { countryAt } from '#src/shared/model/geography/country-locator.ts';
import { KNOWN_PLACES } from '#tests/helpers/known-places.ts';

describe('Country at a point', () => {
  it.each(KNOWN_PLACES)('maps $name to $country', ({ country, lat, lon }) => {
    assert.deepStrictEqual(
      countryAt({
        lat,
        lon,
      }),
      Option.some(country),
    );
  });

  it('maps a coordinate outside every bundled boundary to no country', () => {
    assert.deepStrictEqual(
      countryAt({
        lat: 40.71,
        lon: -74,
      }),
      Option.none(),
    );
  });

  it('maps a coordinate in the open sea to no country', () => {
    assert.deepStrictEqual(
      countryAt({
        lat: 45,
        lon: -30,
      }),
      Option.none(),
    );
  });

  it('bundles one boundary for each country code, each with rings of vertices', () => {
    const codes = Array.map(COUNTRY_BOUNDARIES, (boundary) => {
      return boundary.alpha2;
    });

    assert.deepStrictEqual(Array.dedupe(codes), codes);

    assert.isTrue(
      Array.every(COUNTRY_BOUNDARIES, (boundary) => {
        return boundary.rings.length > 0;
      }),
    );
  });
});
