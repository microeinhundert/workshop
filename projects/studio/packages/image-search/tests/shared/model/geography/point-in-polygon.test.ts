import { assert, describe, it } from '@effect/vitest';

import { isPointInRing } from '#src/shared/model/geography/point-in-polygon.ts';

/**
 * A square of two degrees around the origin, as flat longitude and latitude pairs.
 */
const SQUARE = [-1, -1, 1, -1, 1, 1, -1, 1];

/**
 * An L-shaped ring whose notch holds the point (1.5, 1.5).
 */
const NOTCHED_RING = [0, 0, 2, 0, 2, 1, 1, 1, 1, 2, 0, 2];

describe('Point in ring', () => {
  it('holds a point inside a ring', () => {
    assert.isTrue(
      isPointInRing(SQUARE, {
        lat: 0.5,
        lon: -0.5,
      }),
    );
  });

  it('refuses a point outside a ring', () => {
    assert.isFalse(
      isPointInRing(SQUARE, {
        lat: 0,
        lon: 1.5,
      }),
    );
  });

  it('refuses a point in the notch of a concave ring and holds one in its arm', () => {
    assert.isFalse(
      isPointInRing(NOTCHED_RING, {
        lat: 1.5,
        lon: 1.5,
      }),
    );

    assert.isTrue(
      isPointInRing(NOTCHED_RING, {
        lat: 0.5,
        lon: 1.5,
      }),
    );
  });

  it('refuses every point for a ring without area', () => {
    assert.isFalse(
      isPointInRing([0, 0, 1, 1], {
        lat: 0,
        lon: 0,
      }),
    );
  });
});
