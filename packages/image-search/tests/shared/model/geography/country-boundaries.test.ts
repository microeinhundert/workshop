import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { boundaryOf } from '#src/shared/model/geography/country-boundaries.ts';

describe('Country boundaries', () => {
  it('finds the boundary of a country by its code', () => {
    assert.deepStrictEqual(
      Option.map(boundaryOf('ES'), (boundary) => {
        return boundary.name;
      }),
      Option.some('Spain'),
    );
  });
});
