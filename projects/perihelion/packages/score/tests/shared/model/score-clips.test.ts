import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { actJson, apronClip, apronLane, apronScore, effectClipJson, scoreJson, WHITE } from '#tests/helpers/score-json.ts';

/**
 * A Lane of an effect with a Clip on each of some beats, the first of which gives it its ID.
 */
const effectLane = (kind: string, ...beats: readonly [number, ...number[]]) => {
  return {
    Clips: Array.map(beats, (beat) => {
      return effectClipJson([`shot-${beat}`, beat, 2]);
    }),
    Id: `from-${beats[0]}`,
    Kind: kind,
  };
};

/**
 * A Score with more Clips than one may have.
 */
const crowdedScore = () => {
  const clips = Array.makeBy(4097, (index) => {
    return apronClip([`clip-${index}`, index, 1]);
  });

  return {
    ...apronScore(...clips),
    Acts: [
      actJson({
        Beats: 4500,
      }),
    ],
  };
};

/**
 * Scores whose Clips lie where they cannot, each with what its refusal says.
 */
const REFUSED = [
  {
    json: apronScore(apronClip(['one', 0, 8]), apronClip(['two', 7, 8])),
    refusal: ruledAt('clips-in-order', {
      issue: 'the Clip starts at beat 7, before one, the one before it in its Lane, ends at beat 8',
      path: ['lanes', 0, 'clips', 1, 'startBeat'],
    }),
    what: 'Clips of one Lane that overlap',
  },
  {
    json: apronScore(apronClip(['one', 8, 8]), apronClip(['two', 0, 8])),
    refusal: ruledAt('clips-in-order', {
      issue: 'the Clip starts at beat 0, before one, the one before it in its Lane, ends at beat 16',
      path: ['lanes', 0, 'clips', 1, 'startBeat'],
    }),
    what: 'Clips out of their order',
  },
  {
    json: apronScore(apronClip(['one', 28, 8])),
    refusal: ruledAt('clip-in-show', {
      issue: 'the Clip ends at beat 36, after the Show, which its Acts end at beat 32',
      path: ['lanes', 0, 'clips', 0, 'lengthBeats'],
    }),
    what: 'a Clip past the Show’s end',
  },
  {
    json: apronScore(apronClip(['one', 0, 8]), apronClip(['one', 8, 8])),
    refusal: ruledAt('one-clip-id', {
      issue: 'the ID one is given twice: each of a Score has one of its own',
      path: ['lanes', 0, 'clips', 1, 'id'],
    }),
    what: 'two Clips with one ID',
  },
  {
    json: {
      ...crowdedScore(),
      ColourPresets: [
        {
          Color: WHITE,
          Name: 'Key',
        },
      ],
    },
    refusal: ruledAt('clip-count', {
      issue: 'a Score has 4096 Clips at most, and this one 4097',
      path: ['lanes'],
    }),
    what: 'more Clips than the Stage takes, and for that alone',
  },
  {
    json: scoreJson({
      Lanes: [effectLane('Confetti', 0, 16)],
    }),
    refusal: ruledAt('one-confetti-shot', {
      issue: 'a Show has one shot of confetti at most',
      path: ['lanes', 0, 'clips', 1],
    }),
    what: 'a second shot of confetti',
  },
  {
    json: scoreJson({
      Lanes: [effectLane('Flames', 0), effectLane('Flames', 16)],
    }),
    refusal: ruledAt('one-lane-per-effect', {
      issue: 'an effect has one Lane, and flames has one already',
      path: ['lanes', 1, 'kind'],
    }),
    what: 'a second Lane of the flames',
  },
  {
    json: scoreJson({
      Lanes: [apronLane(), apronLane()],
    }),
    refusal: ruledAt('one-lane-id', {
      issue: 'the ID apron is given twice: each of a Score has one of its own',
      path: ['lanes', 1, 'id'],
    }),
    what: 'two Lanes with one ID',
  },
];

describe('The Clips of a Score', () => {
  it.effect.each(REFUSED)('refuse $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect.each([
    {
      length: 0.2,
      second: 0.3,
      start: 0.1,
      what: 'a rounding of their numbers',
    },
    {
      length: 0.334,
      second: 0.333,
      start: 0,
      what: 'a triplet of three decimals',
    },
  ])('may touch in spite of $what', ({ length, second, start }) => {
    return Effect.gen(function* () {
      const json = apronScore(apronClip(['one', start, length]), apronClip(['two', second, 1]));

      const { lanes } = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);

      assert.strictEqual(lanes[0]?.clips.length, 2);
    });
  });
});
