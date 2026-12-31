import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Grid, trackSecondsAt } from '#src/shared/model/grid.ts';

/**
 * A Grid of two stretches with an upbeat of a second: 120 BPM up to beat 8, then 60, then on at 240 from beat 12.
 */
const GRID = {
  Anchors: [
    {
      Beat: 0,
      Seconds: -1,
    },
    {
      Beat: 8,
      Seconds: 3,
    },
    {
      Beat: 12,
      Seconds: 7,
    },
  ],
  Tempo: 240,
};

describe('The Grid of a Track', () => {
  it.effect.each([
    {
      beat: -2,
      seconds: -2,
      what: 'before the first anchor',
    },
    {
      beat: 4,
      seconds: 1,
      what: 'between two anchors',
    },
    {
      beat: 8,
      seconds: 3,
      what: 'at an anchor',
    },
    {
      beat: 9,
      seconds: 4,
      what: 'after a change of the tempo',
    },
    {
      beat: 16,
      seconds: 8,
      what: 'after the last anchor',
    },
  ])('places a beat $what', ({ beat, seconds }) => {
    return Effect.gen(function* () {
      const grid = yield* Schema.decodeEffect(Grid)(GRID);

      assert.strictEqual(trackSecondsAt(grid, beat), seconds);
    });
  });

  it.effect('goes at the fastest tempo between anchors whose seconds are not exact as doubles', () => {
    return Effect.gen(function* () {
      const fastest = {
        Anchors: [
          {
            Beat: 0,
            Seconds: 0,
          },
          {
            Beat: 2,
            Seconds: 0.4,
          },
          {
            Beat: 3,
            Seconds: 0.6,
          },
        ],
        Tempo: 300,
      };

      const { anchors } = yield* Schema.decodeEffect(Grid)(fastest);

      assert.strictEqual(anchors.length, 3);
    });
  });
});
