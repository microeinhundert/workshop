import { assert, describe, it } from '@effect/vitest';

import { changedPixels } from '#src/shared/model/changed-pixels.ts';

/**
 * A picture of one pixel in a shade of grey, 0 to 255, beside a black one.
 */
const greyBesideBlack = (shade: number): Uint8ClampedArray => {
  return Uint8ClampedArray.of(shade, shade, shade, 255, 0, 0, 0, 255);
};

describe('changedPixels', () => {
  // On black, a grey of 89 has a contrast of 2.99 : 1 and one of 90 of 3.05 : 1.
  it.each([
    {
      expected: 0,
      shade: 89,
      title: 'leaves out a pixel whose change is hard to tell',
    },
    {
      expected: 1,
      shade: 90,
      title: 'counts a pixel whose change has a contrast of 3 : 1',
    },
  ])('$title', ({ expected, shade }) => {
    assert.strictEqual(changedPixels(greyBesideBlack(0), greyBesideBlack(shade)), expected);
    assert.strictEqual(changedPixels(greyBesideBlack(shade), greyBesideBlack(0)), expected);
  });
});
