import { assert, describe, it } from '@effect/vitest';

import { boundaryOf } from '#src/shared/model/geography/country-boundaries.ts';

describe('Country boundaries', () => {
  it('finds the boundary of a country by its code', () => {
    assert.strictEqual(boundaryOf('ES').name, 'Spain');
  });
});
