import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { type Gesture, keyed } from '#src/shared/lib/zoom-gestures.ts';
import { UNZOOMED } from '#src/shared/model/zoom-view.ts';

/**
 * A view zoomed to twice its size in a 400 by 300 frame centred at (200, 150).
 */
const ZOOMED: Gesture = {
  frame: {
    centre: {
      x: 200,
      y: 150,
    },
    height: 300,
    width: 400,
  },
  view: {
    scale: 2,
    x: 0,
    y: 0,
  },
};

describe('Zoom keys', () => {
  it('zooms around the centre with + and -, and back to the view as it is with 0', () => {
    const steps = [keyed(ZOOMED, '+'), keyed(ZOOMED, '-'), keyed(ZOOMED, '0')];

    assert.deepStrictEqual(steps, [
      Option.some({
        scale: 3,
        x: 0,
        y: 0,
      }),
      Option.some({
        scale: 4 / 3,
        x: 0,
        y: 0,
      }),
      Option.some(UNZOOMED),
    ]);
  });

  it('pans a zoomed view to show more of the side an arrow points to', () => {
    const steps = [keyed(ZOOMED, 'ArrowLeft'), keyed(ZOOMED, 'ArrowDown')];

    assert.deepStrictEqual(steps, [
      Option.some({
        scale: 2,
        x: 48,
        y: 0,
      }),
      Option.some({
        scale: 2,
        x: 0,
        y: -48,
      }),
    ]);
  });

  it('leaves the arrows, 0 and every other key to the page while the view is drawn as it is', () => {
    const unzoomed: Gesture = {
      ...ZOOMED,
      view: UNZOOMED,
    };

    assert.deepStrictEqual([keyed(unzoomed, 'ArrowRight'), keyed(unzoomed, '0'), keyed(ZOOMED, 'Enter')], [Option.none(), Option.none(), Option.none()]);
  });
});
