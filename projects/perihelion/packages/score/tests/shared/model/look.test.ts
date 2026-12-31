import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { apronEntry, type JsonFields, lookJson, looksLane, scoreJson } from '#tests/helpers/score-json.ts';

/**
 * A Score that brings one Look and plays it, with some fields in place of the Clip's own.
 */
const playing = (set: JsonFields, fields: JsonFields = {}) => {
  return scoreJson({
    Lanes: [looksLane('Low', fields)],
    Looks: [lookJson('Low', set)],
  });
};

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
  Surfaces: 'Wall',
};

/**
 * What the Rails do in a Look that sets no light.
 */
const RAILS = {
  Rails: [
    {
      Index: 0,
      Parameters: {
        Height: {
          Height: 9,
        },
      },
    },
  ],
};

/**
 * A reaction that scales light.
 */
const ENERGY = {
  Reaction: {
    Kind: 'Energy',
    LoudLevel: 1,
    QuietLevel: 0,
  },
};

/**
 * Scores with a Look that cannot be played, each with what its refusal says.
 */
const REFUSED = [
  {
    json: playing({}),
    refusal: ruledAt('look-is-set', {
      issue: 'the Look sets nothing of the Stage',
      path: ['looks', 0, 'name'],
    }),
    what: 'nothing in it',
  },
  {
    json: playing({
      Fixtures: [
        {
          Parameters: {
            Dimmer: {
              Values: [1],
            },
          },
        },
      ],
    }),
    refusal: ruledAt('head-in-group', {
      issue: 'an entry names the group of its heads',
      path: ['looks', 0, 'fixtures', 0, 'group'],
    }),
    what: 'heads of no group',
  },
  {
    json: playing({
      Screens: [
        {
          ...RINGS,
          bIsResynced: true,
        },
      ],
    }),
    refusal: ruledAt('clip-resync', {
      issue: 'the cycles of a Clip start with it, or as far in as its offset says',
      path: ['looks', 0, 'screens', 0, 'isResynced'],
    }),
    what: 'a picture that starts its cycles itself',
  },
  {
    json: playing({
      Screens: [
        {
          Preset: 'Rings',
        },
      ],
    }),
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no screen preset Rings, and none at all',
      path: ['looks', 0, 'screens', 0, 'preset'],
    }),
    what: 'an unknown screen preset',
  },
  {
    json: playing({
      Fixtures: [
        apronEntry({
          Parameters: {
            Color: {
              Values: [
                {
                  Preset: 'Ice',
                },
              ],
            },
          },
        }),
      ],
    }),
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no colour preset Ice, and none at all',
      path: ['looks', 0, 'fixtures', 0, 'parameters', 'color', 'preset'],
    }),
    what: 'an unknown colour preset',
  },
  {
    json: playing(
      {
        Screens: [RINGS],
      },
      {
        Crossing: 'Cut',
        FadeInBeats: 1,
      },
    ),
    refusal: ruledAt('cut-has-no-fade', {
      issue: 'a cut takes no time, and the fade in takes 1 beats',
      path: ['lanes', 0, 'clips', 0, 'fadeInBeats'],
    }),
    what: 'a cut that takes a beat',
  },
];

describe('A Look', () => {
  it.effect.each(REFUSED)('is refused with $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect('is refused with changes to a screen preset that make it draw too many pictures', () => {
    return Effect.gen(function* () {
      const json = {
        ...playing({
          Screens: [
            {
              Overrides: [
                {
                  Effects: [
                    {
                      Count: {
                        Values: [6],
                      },
                      Kind: 'Echo',
                    },
                    {
                      Kind: 'Split',
                    },
                    {
                      Kind: 'Posterise',
                    },
                  ],
                  Name: 'Base',
                },
              ],
              Preset: 'Rings',
            },
          ],
        }),
        ScreenPresets: [
          {
            Layers: RINGS.Layers,
            Name: 'Rings',
          },
        ],
      };

      const refusal = yield* scoreRefusal(json);

      assert.include(refusal, '(picture-budget)');
      assert.include(refusal, 'at ["looks"][0]["screens"][0]["overrides"]');
    });
  });

  it.effect('may set several parts of the Stage, which a Clip lets the energy scale and lets in by a wipe', () => {
    return Effect.gen(function* () {
      const json = playing(
        {
          ...RAILS,
          Fixtures: [apronEntry()],
          Screens: [RINGS],
        },
        {
          ...ENERGY,
          Crossing: 'Wipe',
          FadeInBeats: 2,
        },
      );

      const { lanes } = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);

      assert.deepStrictEqual(
        Array.map(lanes, ({ kind }) => {
          return kind;
        }),
        ['looks'],
      );
    });
  });

  it.effect('has no field for another Look', () => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(
        playing({
          ...RAILS,
          Look: 'Low',
        }),
      );

      assert.strictEqual(message, 'Expected no excess property\n  at ["Looks"][0]["Look"]');
    });
  });
});
