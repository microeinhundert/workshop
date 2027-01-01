import { assert, describe, it } from '@effect/vitest';
import { Array, Number } from 'effect';

import { BEAT_RATE } from '#src/features/sync/model/click-track.ts';
import { HIT_BEATS, hitOffsets } from '#src/features/sync/model/seen-hits.ts';

/**
 * Whether a flash of a twentieth of a second is still seen so many seconds after it began.
 */
const isShown = Number.between({
  maximum: 0.05,
  minimum: 0,
});

describe('Hits seen in a recording', () => {
  it('are each found beside their click, also the one that a slow picture shows nearly half a beat after it', () => {
    const clicks = Array.map(HIT_BEATS, (beat) => {
      return beat / BEAT_RATE;
    });

    const lags = [0.02, 0.02, 0.02, 0.02, 0.02, 0.215];
    const lights = Array.zipWith(clicks, lags, Number.sum);

    const frames = Array.makeBy(60 * 60, (frame) => {
      const seconds = frame / 60;

      const lit = Array.filter(lights, (light) => {
        return isShown(seconds - light);
      });

      return {
        level: 50 + 60 * lit.length,
        seconds,
      };
    });

    const offsets = Array.getSomes(hitOffsets(frames, 1 / 60, clicks));

    assert.lengthOf(offsets, lags.length);

    Array.forEach(Array.zip(offsets, lags), ([offset, lag]) => {
      assert.closeTo(offset, lag, 1 / 60);
    });
  });
});
