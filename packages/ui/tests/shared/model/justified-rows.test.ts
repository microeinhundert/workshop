import { assert, describe, it } from '@effect/vitest';

import { justifiedRows, rowHolding } from '#src/shared/model/justified-rows.ts';

/**
 * A row 1000px wide that aims at 200px tall rows, 10px apart.
 */
const WIDE_ROWS = {
  gap: 10,
  rowHeight: 200,
  width: 1000,
};

describe('Justified rows', () => {
  it('fills a row with the items whose widths at the row height reach the width', () => {
    const rows = justifiedRows({
      ...WIDE_ROWS,
      ratios: [2, 2, 1.6, 1],
    });

    assert.deepStrictEqual(rows[0], {
      end: 3,
      height: 175,
      isFilled: true,
      start: 0,
    });
  });

  it('leaves the last row at the row height, unstretched', () => {
    const rows = justifiedRows({
      ...WIDE_ROWS,
      ratios: [2, 2, 1.6, 1],
    });

    assert.deepStrictEqual(rows[1], {
      end: 4,
      height: 200,
      isFilled: false,
      start: 3,
    });
  });

  it('gives a panorama wider than the row a row of its own', () => {
    const rows = justifiedRows({
      ...WIDE_ROWS,
      ratios: [8, 1],
    });

    assert.deepStrictEqual(rows[0], {
      end: 1,
      height: 125,
      isFilled: true,
      start: 0,
    });
  });

  it('lays out no rows for no items', () => {
    const rows = justifiedRows({
      ...WIDE_ROWS,
      ratios: [],
    });

    assert.deepStrictEqual(rows, []);
  });

  it('finds the row that holds an item', () => {
    const rows = justifiedRows({
      ...WIDE_ROWS,
      ratios: [2, 2, 1.6, 1, 1],
    });

    assert.deepStrictEqual([rowHolding(rows, 0), rowHolding(rows, 4)], [0, 1]);
  });
});
