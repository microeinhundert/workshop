import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { boundaryOf, COUNTRY_BOUNDARIES, COUNTRY_ORDER } from '#src/shared/model/geography/country-boundaries.ts';
import { CountryCodeSchema } from '#src/shared/model/geography/country-code.ts';

describe('Country boundaries', () => {
  it('tries every bundled country once, and no other', () => {
    assert.sameMembers([...COUNTRY_ORDER], [...CountryCodeSchema.literals]);
    assert.deepStrictEqual(Array.dedupe(COUNTRY_ORDER), COUNTRY_ORDER);
    assert.strictEqual(COUNTRY_BOUNDARIES.length, CountryCodeSchema.literals.length);
  });

  it('finds the boundary of a country by its code', () => {
    assert.deepStrictEqual(
      Option.map(boundaryOf('ES'), (boundary) => {
        return boundary.name;
      }),
      Option.some('Spain'),
    );
  });
});
