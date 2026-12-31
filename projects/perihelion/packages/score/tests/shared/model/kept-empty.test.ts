import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema, Tuple } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { apronClip, apronLane, scoreJson } from '#tests/helpers/score-json.ts';

/**
 * Where something starts and how long it is, beats.
 */
type Beats = readonly [startBeat: number, lengthBeats: number];

/**
 * A Score with one Lane that has some Clips and keeps some beats empty.
 */
const keeping = (spans: readonly Beats[], clips: readonly Beats[] = []) => {
  const played = Array.map(clips, ([startBeat, lengthBeats], index) => {
    return apronClip([`clip-${index}`, startBeat, lengthBeats]);
  });

  return scoreJson({
    Lanes: [
      {
        ...apronLane(...played),
        KeptEmpty: Array.map(spans, ([startBeat, lengthBeats]) => {
          return {
            LengthBeats: lengthBeats,
            StartBeat: startBeat,
          };
        }),
      },
    ],
  });
};

/**
 * Where the spans of the Lane stand.
 */
const SPANS = ['lanes', 0, 'keptEmpty'];

/**
 * What the refusal of a span with a Clip in it says.
 */
const COVERED = 'a Clip lies in the span: the beats that a Clip plays leave the span';

/**
 * Lanes whose spans cannot be, each with what its refusal says.
 */
const REFUSED = [
  {
    json: keeping([Tuple.make(0, 4), Tuple.make(4, 4)]),
    refusal: ruledAt('kept-empty-in-order', {
      issue: 'the span starts at beat 4, and the one before it ends at beat 4: spans that touch are one',
      path: [...SPANS, 1, 'startBeat'],
    }),
    what: 'touch',
  },
  {
    json: keeping([Tuple.make(8, 4), Tuple.make(0, 4)]),
    refusal: ruledAt('kept-empty-in-order', {
      issue: 'the span starts at beat 0, and the one before it ends at beat 12: spans that touch are one',
      path: [...SPANS, 1, 'startBeat'],
    }),
    what: 'are out of order',
  },
  {
    json: keeping([Tuple.make(0, 4), Tuple.make(8, 8)], [Tuple.make(4, 5)]),
    refusal: ruledAt('kept-empty-in-order', {
      issue: COVERED,
      path: [...SPANS, 1],
    }),
    what: 'begin under a Clip',
  },
  {
    json: keeping([Tuple.make(0, 16)], [Tuple.make(4, 4)]),
    refusal: ruledAt('kept-empty-in-order', {
      issue: COVERED,
      path: [...SPANS, 0],
    }),
    what: 'have a Clip in their middle',
  },
  {
    json: keeping([Tuple.make(24, 16)]),
    refusal: ruledAt('kept-empty-in-order', {
      issue: 'the span ends at beat 40, after the Show, which its Acts end at beat 32',
      path: [...SPANS, 0, 'lengthBeats'],
    }),
    what: 'end after the Show',
  },
];

describe('The beats that a Lane keeps empty', () => {
  it.effect.each(REFUSED)('are refused where they $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect('may be shorter than the shortest Clip, as a small trim leaves them', () => {
    return Effect.gen(function* () {
      const json = keeping([Tuple.make(7.97, 0.03)], [Tuple.make(0, 7.97)]);

      const { lanes } = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);

      assert.strictEqual(lanes[0]?.keptEmpty?.length, 1);
    });
  });

  it.effect('may touch the Clips on both sides, to within a rounding', () => {
    return Effect.gen(function* () {
      const json = keeping([Tuple.make(3.999, 4.002), Tuple.make(16, 16)], [Tuple.make(0, 4), Tuple.make(8, 8)]);

      const { lanes } = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);

      assert.strictEqual(lanes[0]?.keptEmpty?.length, 2);
    });
  });
});
