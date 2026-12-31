import { assert, describe, it } from '@effect/vitest';
import { unexpectedAt } from '@microeinhundert/test-kit';
import { Effect, Schema } from 'effect';

import { scoreFor } from '#src/shared/model/score.ts';
import { TrackId } from '#src/shared/model/track-id.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { apronClip, apronEntry, apronScore, scoreJson, TRACK } from '#tests/helpers/score-json.ts';

/**
 * Scores with a field that the format does not take, each with what its refusal says.
 */
const REFUSED = [
  {
    json: scoreJson({
      Version: 0,
    }),
    refusal: unexpectedAt(['Version'], 'version 1 of the format'),
    what: 'another version of the format',
  },
  {
    json: apronScore(
      apronClip(['one', 0, 8], {
        Entries: [
          apronEntry({
            Parameters: {
              Dimmer: {
                Values: [2],
              },
            },
          }),
        ],
      }),
    ),
    refusal: unexpectedAt(['Lanes', 0, 'Clips', 0, 'Entries', 0, 'Parameters', 'Dimmer', 'Values', 0], '0 to 1'),
    what: 'a value out of its range',
  },
  {
    json: apronScore(
      apronClip(['one', 0, 8], {
        Colour: 'Red',
      }),
    ),
    refusal: 'Expected no excess property\n  at ["Lanes"][0]["Clips"][0]["Colour"]',
    what: 'a field the format does not have',
  },
  {
    json: apronScore(apronClip(['One', 0, 8])),
    refusal: unexpectedAt(['Lanes', 0, 'Clips', 0, 'Id'], '1 to 64 small letters, digits and -'),
    what: 'an ID with capitals',
  },
];

describe('A Score', () => {
  it.effect.each(REFUSED)('refuses $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect('is refused for another Track than its own', () => {
    return Effect.gen(function* () {
      const other = TrackId.make('2307c96b271749ccf91e127558c004b00d0b7a340c4f294eb0fd3e92effc43ad');

      const { message } = yield* Effect.flip(Schema.decodeUnknownEffect(scoreFor(other), STRICT)(scoreJson()));
      const own = yield* Schema.decodeUnknownEffect(scoreFor(TRACK), STRICT)(scoreJson());

      assert.strictEqual(
        message,
        ruledAt('same-track', {
          issue: `the Score is written for another Track than ${other}`,
          path: ['track'],
        }),
      );
      assert.strictEqual(own.track, TRACK);
    });
  });
});
