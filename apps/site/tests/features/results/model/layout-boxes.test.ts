import { assert, describe, it } from '@effect/vitest';

import { boxLabel, boxRect } from '#src/features/results/model/layout-boxes.ts';

describe('Layout boxes', () => {
  it('places a box of the layout grid in the pixels of the image', () => {
    const rect = boxRect([250, 100, 750, 600], {
      height: 2000,
      width: 1000,
    });

    assert.deepStrictEqual(rect, {
      height: 1000,
      width: 500,
      x: 100,
      y: 500,
    });
  });

  it('reads a box as its coordinates', () => {
    assert.strictEqual(boxLabel([255, 650, 974, 987], 'Removed'), '255, 650, 974, 987');
  });

  it('reads a missing box as the given text', () => {
    assert.strictEqual(boxLabel(null, 'Removed'), 'Removed');
  });
});
