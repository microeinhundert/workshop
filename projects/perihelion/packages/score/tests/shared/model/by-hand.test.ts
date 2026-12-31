import { assert, describe, it } from '@effect/vitest';
import { unexpectedAt } from '@microeinhundert/test-kit';
import { Array, Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { type JsonFields, positionJson, scoreJson, WHITE } from '#tests/helpers/score-json.ts';

/**
 * A Score that brings a colour preset and a stored position, with what a person did to it.
 */
const changed = (byHand: JsonFields) => {
  return scoreJson({
    ByHand: byHand,
    ColourPresets: [
      {
        Color: WHITE,
        Name: 'Ice',
      },
    ],
    Positions: [positionJson('Centre')],
  });
};

/**
 * What a person did that does not fit the Score, each with what its refusal says.
 */
const REFUSED = [
  {
    json: changed({
      Changed: {
        ColourPresets: ['Ice', 'Blood'],
      },
    }),
    refusal: ruledAt('changed-names-are-there', {
      issue: 'a person changed Blood, and the Score does not bring it',
      path: ['byHand', 'changed', 'colourPresets', 1],
    }),
    what: 'a changed name that it does not bring',
  },
  {
    json: changed({
      Removed: {
        Positions: ['CENTRE'],
      },
    }),
    refusal: ruledAt('removed-names-are-gone', {
      issue: 'a person removed CENTRE, and the Score brings it',
      path: ['byHand', 'removed', 'positions', 0],
    }),
    what: 'a removed name that it brings',
  },
  {
    json: changed({
      Removed: {
        Looks: ['Low', 'low'],
      },
    }),
    refusal: ruledAt('one-name-once', {
      issue: 'the name low is given twice: each is named once, capitals aside',
      path: ['byHand', 'removed', 'looks', 1],
    }),
    what: 'a name twice',
  },
  {
    json: changed({
      Changed: {},
    }),
    refusal: ruledAt('no-empty-object', {
      issue: 'an empty object says nothing: leave the field out',
      path: ['byHand', 'changed'],
    }),
    what: 'no change at all',
  },
];

describe('What a person did to a Score', () => {
  it.effect.each(REFUSED)('is refused with $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect('is told apart by kind, so a removed Look may have the name of a colour', () => {
    return Effect.gen(function* () {
      const json = changed({
        Changed: {
          ColourPresets: ['ice'],
        },
        Removed: {
          Looks: ['Ice'],
        },
      });

      const { byHand } = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);

      assert.deepStrictEqual(byHand, {
        changed: {
          colourPresets: ['ice'],
        },
        removed: {
          looks: ['Ice'],
        },
      });
    });
  });

  it.effect('has 256 removed names of a kind at most', () => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(
        changed({
          Removed: {
            Drawings: Array.makeBy(257, (index) => {
              return `Drawing ${index}`;
            }),
          },
        }),
      );

      assert.strictEqual(message, unexpectedAt(['ByHand', 'Removed', 'Drawings'], 'a value with a length of at most 256'));
    });
  });
});
