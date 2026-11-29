import { assert, describe, it } from '@effect/vitest';

import { isZoomed, panBy, toggledAt, UNZOOMED, zoomAround, type ZoomFrame } from '#src/shared/model/zoom-view.ts';

/**
 * A 400 by 300 frame centred at (200, 150).
 */
const FRAME: ZoomFrame = {
  centre: {
    x: 200,
    y: 150,
  },
  height: 300,
  width: 400,
};

describe('Zoom view', () => {
  it('keeps the point it zooms around under the pointer', () => {
    const view = zoomAround(UNZOOMED, FRAME, {
      factor: 2,
      point: {
        x: 300,
        y: 150,
      },
    });

    assert.deepStrictEqual(view, {
      scale: 2,
      x: -100,
      y: 0,
    });
  });

  it('zooms no further than four times and no less than drawn as it is', () => {
    const closest = zoomAround(UNZOOMED, FRAME, {
      factor: 10,
      point: FRAME.centre,
    });

    const farthest = zoomAround(closest, FRAME, {
      factor: 0.01,
      point: FRAME.centre,
    });

    assert.deepStrictEqual([closest.scale, farthest], [4, UNZOOMED]);
  });

  it('pans a zoomed view no further than its edges', () => {
    const zoomed = zoomAround(UNZOOMED, FRAME, {
      factor: 2,
      point: FRAME.centre,
    });

    const view = panBy(zoomed, FRAME, {
      x: 1000,
      y: -1000,
    });

    assert.deepStrictEqual(view, {
      scale: 2,
      x: 200,
      y: -150,
    });
  });

  it('does not pan a view drawn as it is', () => {
    const view = panBy(UNZOOMED, FRAME, {
      x: 50,
      y: 50,
    });

    assert.deepStrictEqual(view, UNZOOMED);
  });

  it('zooms in on a double tap and back out on the next', () => {
    const zoomedIn = toggledAt(UNZOOMED, FRAME, FRAME.centre);
    const zoomedOut = toggledAt(zoomedIn, FRAME, FRAME.centre);

    assert.deepStrictEqual([isZoomed(zoomedIn), zoomedOut], [true, UNZOOMED]);
  });
});
