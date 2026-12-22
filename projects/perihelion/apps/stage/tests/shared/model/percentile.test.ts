import { assert, describe, it } from '@effect/vitest';

import { median } from '#src/shared/model/percentile.ts';

describe('Percentile', () => {
  it('median gives the middle of the values in any order, the mean of the two in the middle of an even number', () => {
    assert.strictEqual(median([30, 10, 20]), 20);
    assert.strictEqual(median([14, 6, 6, 14]), 10);
    assert.strictEqual(median([7]), 7);
  });

  it('median gives 0 for no values', () => {
    assert.strictEqual(median([]), 0);
  });
});
