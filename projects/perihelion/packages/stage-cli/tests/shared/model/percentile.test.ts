import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Number } from 'effect';

import { median, percentile } from '#src/shared/model/percentile.ts';

describe('Percentile', () => {
  it('percentile gives the sorted value at the nearest rank, the one value there is for every percent', () => {
    const sorted = Array.makeBy(100, Number.increment);

    assertSome(percentile(sorted, 95), 95);
    assertSome(percentile(sorted, 99), 99);
    assertSome(percentile([12.5], 99), 12.5);
    assertSome(percentile([10, 20, 30, 40, 50], 24), 20);
  });

  it('percentile gives nothing for no values, for 0 percent and for more than 100', () => {
    assertNone(percentile([], 95));
    assertNone(percentile([1, 2], 0));
    assertNone(percentile([1, 2], 101));
  });

  it('median gives the middle of the values in any order, the mean of the two in the middle of an even number', () => {
    assert.strictEqual(median([30, 10, 20]), 20);
    assert.strictEqual(median([14, 6, 6, 14]), 10);
    assert.strictEqual(median([7]), 7);
  });

  it('median gives 0 for no values', () => {
    assert.strictEqual(median([]), 0);
  });
});
