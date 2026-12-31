import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { apronClip, apronEntry, apronScore, type JsonFields } from '#tests/helpers/score-json.ts';

/**
 * A Score with one Clip of the apron that programs some channels.
 */
const programming = (parameters: JsonFields) => {
  return apronScore(
    apronClip(['one', 0, 8], {
      Entries: [
        apronEntry({
          Parameters: parameters,
        }),
      ],
    }),
  );
};

/**
 * Where the channels of the first entry stand.
 */
const PARAMETERS = ['lanes', 0, 'clips', 0, 'entries', 0, 'parameters'];

describe('What an entry says', () => {
  it.effect.each([
    {
      json: programming({}),
      refusal: ruledAt('no-empty-object', {
        issue: 'an empty object says nothing: leave the field out',
        path: PARAMETERS,
      }),
      what: 'nothing',
    },
    {
      json: programming({
        Dimmer: {
          Phaser: {
            Phases: [0, 65_536],
            Steps: [
              {
                Value: 0,
              },
              {
                Value: 1,
              },
            ],
          },
        },
      }),
      refusal: ruledAt('small-numbers', {
        issue: 'a number is -65535 to 65535',
        path: [...PARAMETERS, 'dimmer', 'phaser', 'phases', 1],
      }),
      what: 'a number too large to count with',
    },
  ])('is refused where it is $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect('may leave a framing blade as it is', () => {
    return Effect.gen(function* () {
      const json = programming({
        Framing: [
          {},
          {
            Insertion: {
              Values: [0.5],
            },
          },
        ],
      });

      const { lanes } = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);

      assert.strictEqual(lanes.length, 1);
    });
  });
});
