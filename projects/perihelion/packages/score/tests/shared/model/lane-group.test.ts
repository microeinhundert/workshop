import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema, Struct } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { apronClip, apronEntry, apronScore, clipJson, type JsonFields, positionEntry, positionJson, scoreJson, wallScore } from '#tests/helpers/score-json.ts';

/**
 * A Score with one Lane of lasers and one Clip on it, which lights what an entry names.
 */
const lasersScore = (lane: JsonFields, entry: JsonFields) => {
  const lit = Struct.assign(entry, {
    Parameters: {
      Level: {
        Values: [1],
      },
    },
  });

  return scoreJson({
    Lanes: [
      {
        ...lane,
        Clips: [
          clipJson(['one', 0, 8], {
            Entries: [lit],
          }),
        ],
        Id: 'lasers',
        Kind: 'Lasers',
      },
    ],
  });
};

/**
 * Where the first entry of the first Clip stands.
 */
const ENTRY = ['lanes', 0, 'clips', 0, 'entries', 0];

/**
 * Scores with an entry that reaches out of its Lane's group, each with what its refusal says.
 */
const REFUSED = [
  {
    json: apronScore(
      apronClip(['one', 0, 8], {
        Entries: [
          apronEntry({
            Group: {
              Group: 'Rails',
            },
          }),
        ],
      }),
    ),
    refusal: ruledAt('lane-group', {
      issue: 'the Lane plays apron, and so do the entries of its Clips',
      path: [...ENTRY, 'group'],
    }),
    what: 'heads of another group',
  },
  {
    json: apronScore(
      apronClip(['one', 0, 8], {
        Entries: [
          apronEntry({
            Id: {
              Id: 3,
            },
          }),
        ],
      }),
    ),
    refusal: ruledAt('head-in-group', {
      issue: 'a single head is named by its group and its index in that, not by an id',
      path: [...ENTRY, 'id'],
    }),
    what: 'a head by its id in the Rig',
  },
  {
    json: {
      ...apronScore(
        apronClip(['one', 0, 8], {
          Entries: [
            positionEntry('Centre', {
              Group: 'Rails',
            }),
          ],
        }),
      ),
      Positions: [
        positionJson('Centre', {
          Entries: [
            apronEntry({
              Group: {
                Group: 'Rails',
              },
              Parameters: {
                Pan: {
                  Values: [0],
                },
              },
            }),
          ],
        }),
      ],
    },
    refusal: ruledAt('lane-group', {
      issue: 'the Lane plays apron, and so do the entries of its Clips',
      path: [...ENTRY, 'group'],
    }),
    what: 'heads of another group with a stored position',
  },
  {
    json: lasersScore(
      {
        Bank: 'Low',
      },
      {
        Index: 2,
      },
    ),
    refusal: ruledAt('lane-group', {
      issue: 'the Lane plays the projectors 0, 1, and so do the entries of its Clips',
      path: [...ENTRY, 'index'],
    }),
    what: 'a projector of another bank',
  },
  {
    json: lasersScore(
      {
        Gap: 4,
      },
      {
        Bank: {
          Bank: 'Gaps',
        },
      },
    ),
    refusal: ruledAt('lane-group', {
      issue: 'the Lane plays the projectors 14, 15, and so do the entries of its Clips',
      path: [...ENTRY, 'bank'],
    }),
    what: 'a bank wider than the gap column of its Lane',
  },
  {
    json: wallScore({
      Layers: [
        {
          Generator: 'Rings',
          Name: 'Base',
        },
      ],
      Surfaces: 'Booth',
    }),
    refusal: ruledAt('lane-group', {
      issue: 'the Lane plays the panels wall, and so do the entries of its Clips',
      path: [...ENTRY, 'surfaces'],
    }),
    what: 'other panels than those of its Lane',
  },
];

describe('The entries of a Lane', () => {
  it.effect.each(REFUSED)('are refused where they name $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect.each([
    {
      lane: {
        Bank: 'Low',
        Gap: 4,
      },
      what: 'a bank and a gap column',
    },
    {
      lane: {},
      what: 'no projectors',
    },
  ])('are not looked at in a Lane that names $what', ({ lane }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(
        lasersScore(lane, {
          Index: 25,
        }),
      );

      assert.strictEqual(
        message,
        ruledAt('laser-lane', {
          issue: 'a Lane of lasers plays a bank or a gap column, one of the two',
          path: ['lanes', 0, 'bank'],
        }),
      );
    });
  });

  it.effect.each([
    {
      entry: {
        Gap: {
          Gap: 4,
        },
      },
      lane: {
        Bank: 'Gaps',
      },
      what: 'a gap column of its bank',
    },
    {
      entry: {
        Index: 25,
      },
      lane: {
        Gap: 9,
      },
      what: 'a projector of its gap column',
    },
  ])('may name $what', ({ entry, lane }) => {
    return Effect.gen(function* () {
      const { lanes } = yield* Schema.decodeUnknownEffect(Score, STRICT)(lasersScore(lane, entry));

      assert.deepStrictEqual(
        Array.map(lanes, ({ kind }) => {
          return kind;
        }),
        ['lasers'],
      );
    });
  });
});
