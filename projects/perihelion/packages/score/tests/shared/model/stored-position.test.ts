import { assert, describe, it } from '@effect/vitest';
import { unexpectedAt } from '@microeinhundert/test-kit';
import { Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { parseJson } from '#tests/helpers/package-files.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { apronClip, apronEntry, apronScore, type JsonFields, lookJson, looksLane, positionEntry, positionJson, scoreJson } from '#tests/helpers/score-json.ts';

/**
 * A Score that brings one stored position, whose only entry sets some channels.
 */
const storing = (parameters: JsonFields) => {
  return scoreJson({
    Positions: [
      positionJson('Centre', {
        Entries: [
          apronEntry({
            Parameters: parameters,
          }),
        ],
      }),
    ],
  });
};

/**
 * A Score whose first Clip sends heads to a stored position, beside some that the Score brings.
 */
const sending = (entry: JsonFields, ...positions: readonly JsonFields[]) => {
  return {
    ...apronScore(
      apronClip(['one', 0, 8], {
        Entries: [entry],
      }),
    ),
    Positions: positions,
  };
};

/**
 * A swing about where a head points.
 */
const SWING = {
  Steps: [
    {
      Value: -5,
    },
    {
      Value: 5,
    },
  ],
};

/**
 * What the refusal of a stored position that does more than point says.
 */
const NOT_STILL = 'a stored position has the values of pan and tilt alone, and nothing in it moves';

/**
 * Where the channels of the first entry of the first stored position stand.
 */
const PARAMETERS = ['positions', 0, 'entries', 0, 'parameters'];

/**
 * Where the entry of the first Clip stands.
 */
const ENTRY = ['lanes', 0, 'clips', 0, 'entries', 0];

/**
 * Scores with a stored position that cannot be played, each with what its refusal says.
 */
const REFUSED = [
  {
    json: storing({
      Dimmer: {
        Values: [1],
      },
      Pan: {
        Values: [0],
      },
    }),
    refusal: ruledAt('position-is-still', {
      issue: NOT_STILL,
      path: [...PARAMETERS, 'dimmer'],
    }),
    what: 'light in it',
  },
  {
    json: storing({
      Tilt: {
        Swing: SWING,
        Values: [10],
      },
    }),
    refusal: ruledAt('position-is-still', {
      issue: NOT_STILL,
      path: [...PARAMETERS, 'tilt', 'swing'],
    }),
    what: 'a swing in it',
  },
  {
    json: storing({
      Pan: {
        Phaser: SWING,
      },
    }),
    refusal: ruledAt('position-is-still', {
      issue: NOT_STILL,
      path: [...PARAMETERS, 'pan', 'phaser'],
    }),
    what: 'a phaser in it',
  },
  {
    json: scoreJson({
      Positions: [
        positionJson('Centre', {
          Entries: [
            {
              Id: {
                Id: 3,
              },
              Parameters: {
                Pan: {
                  Values: [0],
                },
              },
            },
          ],
        }),
      ],
    }),
    refusal: ruledAt('head-in-group', {
      issue: 'a single head is named by its group and its index in that, not by an id',
      path: ['positions', 0, 'entries', 0, 'id'],
    }),
    what: 'a head by its id in the Rig',
  },
  {
    json: storing({}),
    refusal: ruledAt('no-empty-object', {
      issue: 'an empty object says nothing: leave the field out',
      path: PARAMETERS,
    }),
    what: 'an entry that sets nothing',
  },
  {
    json: scoreJson({
      Positions: [positionJson('Centre'), positionJson('centre')],
    }),
    refusal: ruledAt('one-name-once', {
      issue: 'the name centre is given twice: each is named once, capitals aside',
      path: ['positions', 1, 'name'],
    }),
    what: 'the name of another',
  },
  {
    json: sending(positionEntry('Left'), positionJson('Centre')),
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no stored position Left, but Centre',
      path: [...ENTRY, 'position'],
    }),
    what: 'another name than a Clip gives',
  },
  {
    json: scoreJson({
      Lanes: [looksLane('Low')],
      Looks: [
        lookJson('Low', {
          Fixtures: [
            positionEntry('Centre', {
              Group: 'Rails',
            }),
          ],
        }),
      ],
      Positions: [positionJson('Centre')],
    }),
    refusal: ruledAt('position-has-group', {
      issue: 'the stored position Centre has no entry for rails',
      path: ['looks', 0, 'fixtures', 0, 'position'],
    }),
    what: 'nothing for the heads of a Look',
  },
];

describe('A stored position', () => {
  it.effect.each(REFUSED)('is refused with $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect('is taken by a Clip and a Look, whatever the capitals of its name', () => {
    return Effect.gen(function* () {
      const json = {
        ...sending(
          positionEntry('CENTRE', {
            Index: 54,
          }),
          positionJson('Centre'),
        ),
        Looks: [
          lookJson('Low', {
            Fixtures: [
              positionEntry('centre', {
                Selection: {
                  Every: 2,
                  Offset: 1,
                  Order: 'Cells',
                },
              }),
            ],
          }),
        ],
      };

      const score = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);
      const text = yield* Schema.encodeEffect(Schema.fromJsonString(Score))(score);
      const written = yield* parseJson(text);

      assert.deepStrictEqual(written, json);
    });
  });

  it.effect('sends no head past the last of its group', () => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(
        sending(
          positionEntry('Centre', {
            Index: 55,
          }),
          positionJson('Centre'),
        ),
      );

      assert.include(message, 'index 55 is past the last head of apron, whose 55 heads are 0 to 54');
    });
  });

  it.effect('has a name like the others of the Desk', () => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(
        scoreJson({
          Positions: [positionJson('1st')],
        }),
      );

      assert.strictEqual(message, unexpectedAt(['Positions', 0, 'Name'], 'a letter, then letters, digits, spaces, - and _, 32 characters at most'));
    });
  });
});
