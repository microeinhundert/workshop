import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { imageDifference } from '#src/features/comparison/model/image-difference.ts';

/**
 * A 2 × 2 image of one grey, as RGB bytes row by row.
 */
const GREY = Uint8Array.of(100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100);

/**
 * The grey image with its bottom-right pixel 30 brighter in red alone and its top-left 6 darker in every channel.
 */
const CHANGED = Uint8Array.of(94, 94, 94, 100, 100, 100, 100, 100, 100, 130, 100, 100);

/**
 * The two images, 2 × 2.
 */
const PAIR = {
  first: GREY,
  height: 2,
  second: CHANGED,
  width: 2,
};

describe('Image difference', () => {
  it('gives the mean difference of every channel in 255ths and the share of pixels whose largest channel difference passes the threshold', () => {
    const difference = imageDifference(PAIR, {
      grid: 1,
      threshold: 8,
    });

    assert.deepStrictEqual(
      {
        mean: difference.mean,
        over: difference.over,
      },
      {
        mean: 4,
        over: 0.25,
      },
    );
  });

  it('counts a pixel over the threshold only where its largest channel difference is above it, not at it', () => {
    const difference = imageDifference(PAIR, {
      grid: 1,
      threshold: 6,
    });

    assert.strictEqual(difference.over, 0.25);
  });

  it('measures each region of a grid, row by row from the top left, and the whole image from all of them', () => {
    const difference = imageDifference(PAIR, {
      grid: 2,
      threshold: 8,
    });

    assert.deepStrictEqual(difference, {
      grid: 2,
      height: 2,
      mean: 4,
      over: 0.25,
      regions: [
        {
          column: 1,
          mean: 6,
          over: 0,
          row: 1,
        },
        {
          column: 2,
          mean: 0,
          over: 0,
          row: 1,
        },
        {
          column: 1,
          mean: 0,
          over: 0,
          row: 2,
        },
        {
          column: 2,
          mean: 10,
          over: 1,
          row: 2,
        },
      ],
      threshold: 8,
      width: 2,
    });
  });

  it('splits a size the grid does not divide into regions that differ by a pixel at most, and loses none', () => {
    const difference = imageDifference(
      {
        first: new Uint8Array(5 * 3 * 3),
        height: 3,
        second: Uint8Array.from(Array.replicate(3, 5 * 3 * 3)),
        width: 5,
      },
      {
        grid: 2,
        threshold: 8,
      },
    );

    assert.strictEqual(difference.mean, 3);
    assert.deepStrictEqual(
      Array.map(difference.regions, ({ mean }) => {
        return mean;
      }),
      [3, 3, 3, 3],
    );
  });
});
