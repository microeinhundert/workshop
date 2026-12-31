import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { apronClip, apronEntry, apronScore, type JsonFields, scoreJson, wallClip, wallLane, wallScore } from '#tests/helpers/score-json.ts';

/**
 * Where the first Clip stands.
 */
const CLIP = ['lanes', 0, 'clips', 0];

/**
 * A picture of the LED wall.
 */
const RINGS = {
  Layers: [
    {
      Generator: 'Rings',
      Name: 'Base',
    },
  ],
};

/**
 * A Score with one Clip of the apron, which programs some channels and has some fields in place of its own.
 */
const apronPlaying = (parameters: JsonFields, fields: JsonFields) => {
  return apronScore(
    apronClip(['one', 0, 4], {
      Entries: [
        apronEntry({
          Parameters: parameters,
        }),
      ],
      ...fields,
    }),
  );
};

/**
 * A channel at one value.
 */
const FULL = {
  Values: [1],
};

/**
 * Clips that contradict themselves, each with what its refusal says.
 */
const REFUSED = [
  {
    json: apronPlaying(
      {
        Dimmer: FULL,
      },
      {
        FadeInBeats: 5,
      },
    ),
    refusal: ruledAt('fades-in-clip', {
      issue: 'the fade in is longer than the Clip, which lasts 4 beats',
      path: [...CLIP, 'fadeInBeats'],
    }),
    what: 'a fade in longer than its Clip',
  },
  {
    json: apronPlaying(
      {
        Dimmer: FULL,
      },
      {
        FadeInBeats: 2,
        FadeOutBeats: 3,
      },
    ),
    refusal: ruledAt('fades-in-clip', {
      issue: 'the fades are longer than the Clip together, which lasts 4 beats',
      path: [...CLIP, 'fadeOutBeats'],
    }),
    what: 'fades longer than their Clip together',
  },
  {
    json: apronPlaying(
      {
        Dimmer: FULL,
      },
      {
        Reaction: {
          Kind: 'Step',
          Onset: 'Kick',
        },
      },
    ),
    refusal: ruledAt('step-has-phaser', {
      issue: 'an Onset steps a phaser or a swing on, and the Clip has neither',
      path: [...CLIP, 'reaction', 'kind'],
    }),
    what: 'a step on every Onset without a phaser',
  },
  {
    json: apronPlaying(
      {
        Zoom: {
          Values: [20],
        },
      },
      {
        Reaction: {
          Kind: 'Energy',
          LoudLevel: 1,
          QuietLevel: 0,
        },
      },
    ),
    refusal: ruledAt('reaction-has-light', {
      issue: 'the music scales the light of the Clip, and no entry sets any',
      path: [...CLIP, 'reaction', 'kind'],
    }),
    what: 'an energy without light to scale',
  },
  {
    json: wallScore({
      ...RINGS,
      Crossing: {
        Kind: 'Cross',
      },
    }),
    refusal: ruledAt('clip-crossing', {
      issue: 'the pictures of a Clip come in as its crossing and its fade in say',
      path: [...CLIP, 'entries', 0, 'crossing'],
    }),
    what: 'a picture with a crossing of its own',
  },
  {
    json: wallScore({
      ...RINGS,
      bIsResynced: true,
    }),
    refusal: ruledAt('clip-resync', {
      issue: 'the cycles of a Clip start with it, or as far in as its offset says',
      path: [...CLIP, 'entries', 0, 'isResynced'],
    }),
    what: 'a picture that starts its cycles itself',
  },
  {
    json: scoreJson({
      Lanes: [
        wallLane(
          wallClip(RINGS, {
            FadeInBeats: 1,
          }),
        ),
      ],
    }),
    refusal: ruledAt('cut-has-no-fade', {
      issue: 'a cut takes no time, and the fade in takes 1 beats',
      path: [...CLIP, 'fadeInBeats'],
    }),
    what: 'a cut that takes a beat',
  },
];

describe('A Clip', () => {
  it.effect.each(REFUSED)('is refused for $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect('may let the energy scale the light of a picture', () => {
    return Effect.gen(function* () {
      const clip = wallClip(RINGS, {
        OffsetBeats: 2,
        Reaction: {
          Kind: 'Energy',
          LoudLevel: 1,
          QuietLevel: 0,
        },
      });

      const { lanes } = yield* Schema.decodeUnknownEffect(
        Score,
        STRICT,
      )(
        scoreJson({
          Lanes: [wallLane(clip)],
        }),
      );

      assert.strictEqual(lanes[0]?.kind, 'screens');
    });
  });
});
