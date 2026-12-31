import { assert, describe, it } from '@effect/vitest';
import { unexpectedAt } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { musicRefusal, ruledAt } from '#tests/helpers/refusals.ts';
import { musicJson } from '#tests/helpers/score-json.ts';

/**
 * A Grid of anchors, each a beat and its second, which goes on at 120 BPM.
 */
const gridOf = (...anchors: readonly (readonly [beat: number, seconds: number])[]) => {
  return {
    Anchors: Array.map(anchors, ([beat, seconds]) => {
      return {
        Beat: beat,
        Seconds: seconds,
      };
    }),
    Tempo: 120,
  };
};

/**
 * A kick at a time.
 */
const kickAt = (seconds: number) => {
  return {
    Kind: 'Kick',
    Seconds: seconds,
    Strength: 1,
  };
};

/**
 * Documents with a field out of its limits, each with what its refusal says.
 */
const OUT_OF_LIMITS = [
  {
    json: musicJson({
      Version: 2,
    }),
    refusal: unexpectedAt(['Version'], 'version 1 of the format'),
    what: 'another version of the format',
  },
  {
    json: musicJson({
      Track: 'short',
    }),
    refusal: unexpectedAt(['Track'], '64 digits, 0 to 9 and a to f'),
    what: 'an ID that is no hash',
  },
  {
    json: musicJson({
      LengthSeconds: 901,
    }),
    refusal: unexpectedAt(['LengthSeconds'], '1 to 900'),
    what: 'a Track longer than fifteen minutes',
  },
  {
    json: musicJson({
      Energy: [0, 1.5],
    }),
    refusal: unexpectedAt(['Energy', 1], '0 to 1'),
    what: 'an energy out of its range',
  },
];

/**
 * Documents whose fields do not fit together, each with what its refusal says.
 */
const UNFITTING = [
  {
    json: musicJson({
      Grid: gridOf([0, -1]),
      LengthSeconds: 900,
    }),
    refusal: ruledAt('sound-length', {
      issue: 'the sound ends within 900 seconds of the Show’s start, and starts 1 seconds into it',
      path: ['lengthSeconds'],
    }),
    what: 'a sound that ends later than fifteen minutes into the Show',
  },
  {
    json: musicJson({
      Grid: gridOf([4, 0]),
    }),
    refusal: ruledAt('anchors-in-order', {
      issue: 'the first anchor is beat 0, where the Show starts',
      path: ['grid', 'anchors', 0, 'beat'],
    }),
    what: 'a Grid without an anchor at beat 0',
  },
  {
    json: musicJson({
      Grid: gridOf([0, 0], [8, 4], [8, 5]),
    }),
    refusal: ruledAt('anchors-in-order', {
      issue: 'an anchor is 0.0625 beats or more after the one before it, which is at beat 8',
      path: ['grid', 'anchors', 2, 'beat'],
    }),
    what: 'two anchors at one beat',
  },
  {
    json: musicJson({
      Grid: gridOf([0, 0], [8, 0.5]),
    }),
    refusal: ruledAt('grid-tempo', {
      issue: 'from the anchor before it the music would go at 960 beats a minute, and goes at 20 to 300',
      path: ['grid', 'anchors', 1, 'seconds'],
    }),
    what: 'anchors too close in time',
  },
  {
    json: musicJson({
      Grid: gridOf([0, 0.5]),
    }),
    refusal: ruledAt('sound-start', {
      issue: 'the sound starts within the first 4 beats of the Show, and beat 0 falls 0.5 seconds into it',
      path: ['grid', 'anchors', 0, 'seconds'],
    }),
    what: 'a Show that starts after its sound',
  },
  {
    json: musicJson({
      Grid: gridOf([0, -2]),
    }),
    refusal: ruledAt('sound-start', {
      issue: 'the sound starts within the first 4 beats of the Show, and beat 0 falls -2 seconds into it',
      path: ['grid', 'anchors', 0, 'seconds'],
    }),
    what: 'a sound that starts a bar into the Show',
  },
  {
    json: musicJson({
      Onsets: [kickAt(4), kickAt(3)],
    }),
    refusal: ruledAt('onsets-in-order', {
      issue: 'the Onsets are in the order of their times, and the one before this is at 4 seconds',
      path: ['onsets', 1, 'seconds'],
    }),
    what: 'an Onset before the one before it',
  },
  {
    json: musicJson({
      Onsets: [kickAt(17)],
    }),
    refusal: ruledAt('onsets-in-order', {
      issue: 'the sound ends at 16 seconds',
      path: ['onsets', 0, 'seconds'],
    }),
    what: 'an Onset after the end of the sound',
  },
  {
    json: musicJson({
      Energy: Array.replicate(0.5, 66),
    }),
    refusal: ruledAt('slow-energy', {
      issue: 'the energy has 4 values a second at most, and 66 for 16 seconds',
      path: ['energy'],
    }),
    what: 'an energy that changes too fast',
  },
];

describe('The music of a Track', () => {
  it.effect.each([...OUT_OF_LIMITS, ...UNFITTING])('refuses $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* musicRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });
});
