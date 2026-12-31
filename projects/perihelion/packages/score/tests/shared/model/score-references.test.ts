import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { ruledAt, scoreRefusal, STRICT } from '#tests/helpers/refusals.ts';
import { apronClip, apronEntry, apronScore, scoreJson, wallScore, WHITE } from '#tests/helpers/score-json.ts';

/**
 * A colour preset of a name.
 */
const colourPreset = (name: string) => {
  return {
    Color: WHITE,
    Name: name,
  };
};

/**
 * A Clip of the apron whose colour steps between white and a preset.
 */
const steppingTo = (preset: string) => {
  return apronClip(['one', 0, 8], {
    Entries: [
      apronEntry({
        Parameters: {
          Color: {
            Phaser: {
              Steps: [
                {
                  Value: WHITE,
                },
                {
                  Value: {
                    Preset: preset,
                  },
                },
              ],
            },
          },
        },
      }),
    ],
  });
};

/**
 * A screen preset of a name with a layer that echoes six times.
 */
const echoingPreset = (name: string) => {
  return {
    Layers: [
      {
        Effects: [
          {
            Count: {
              Values: [6],
            },
            Kind: 'Echo',
          },
        ],
        Generator: 'Rings',
        Name: 'Base',
      },
    ],
    Name: name,
  };
};

/**
 * The effects of a layer that draws 54 pictures: six echoes, times three for the split, times three for the posterise.
 */
const TOO_MANY = [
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
];

/**
 * Where the first picture of the first Clip stands.
 */
const PICTURE = ['lanes', 0, 'clips', 0, 'entries', 0];

/**
 * Scores with a name that leads nowhere, each with what its refusal says.
 */
const REFUSED = [
  {
    json: apronScore(steppingTo('Ice')),
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no colour preset Ice, and none at all',
      path: [...PICTURE, 'parameters', 'color', 'phaser', 'steps', 1, 'value', 'preset'],
    }),
    what: 'an unknown colour preset in a step of a phaser',
  },
  {
    json: {
      ...apronScore(steppingTo('Ice')),
      ColourPresets: [colourPreset('Blood'), colourPreset('Gold')],
    },
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no colour preset Ice, but Blood, Gold',
      path: [...PICTURE, 'parameters', 'color', 'phaser', 'steps', 1, 'value', 'preset'],
    }),
    what: 'an unknown colour preset beside others',
  },
  {
    json: wallScore({
      Preset: 'Rings',
    }),
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no screen preset Rings, and none at all',
      path: [...PICTURE, 'preset'],
    }),
    what: 'an unknown screen preset',
  },
  {
    json: wallScore({
      Layers: [
        {
          Generator: 'Rings',
          Mask: {
            Drawing: 'Star',
          },
          Name: 'Base',
        },
      ],
    }),
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no drawing Star, and none at all',
      path: [...PICTURE, 'layers', 0, 'mask', 'drawing'],
    }),
    what: 'an unknown drawing of a mask',
  },
  {
    json: scoreJson({
      ScreenPresets: [
        {
          Layers: [
            {
              Generator: 'Rings',
              Name: 'Base',
              Palette: [
                {
                  Preset: 'Ice',
                },
              ],
            },
          ],
          Name: 'Rings',
        },
      ],
    }),
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no colour preset Ice, and none at all',
      path: ['screenPresets', 0, 'layers', 0, 'palette', 0, 'preset'],
    }),
    what: 'an unknown colour preset in a screen preset',
  },
  {
    json: scoreJson({
      ColourPresets: [colourPreset('Ice'), colourPreset('ICE')],
    }),
    refusal: ruledAt('one-name-once', {
      issue: 'the name ICE is given twice: each is named once, capitals aside',
      path: ['colourPresets', 1, 'name'],
    }),
    what: 'two colour presets of one name',
  },
  {
    json: scoreJson({
      ColourPresets: [colourPreset('key')],
    }),
    refusal: ruledAt('palette-names', {
      issue: 'key is a colour of the palette, which each Act gives',
      path: ['colourPresets', 0, 'name'],
    }),
    what: 'a colour preset with the name of a colour of the palette',
  },
];

describe('The names in a Score', () => {
  it.effect.each(REFUSED)('refuses $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });

  it.effect.each([
    {
      name: 'Key',
    },
    {
      name: 'accent',
    },
    {
      name: 'ICE',
    },
  ])('takes the colour preset $name, capitals aside', ({ name }) => {
    return Effect.gen(function* () {
      const json = {
        ...apronScore(steppingTo(name)),
        ColourPresets: [colourPreset('Ice')],
      };

      const { colourPresets } = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);

      assert.strictEqual(colourPresets.length, 1);
    });
  });

  it.effect('refuses changes to a screen preset that make it draw too many pictures', () => {
    return Effect.gen(function* () {
      const json = wallScore(
        {
          Overrides: [
            {
              Effects: TOO_MANY,
              Name: 'Base',
            },
          ],
          Preset: 'rings',
        },
        {
          ScreenPresets: [echoingPreset('Rings')],
        },
      );

      const refusal = yield* scoreRefusal(json);

      assert.match(refusal, /^the layers draw 54 pictures, and may draw 24: /u);
      assert.include(refusal, '(picture-budget)');
      assert.include(refusal, 'at ["lanes"][0]["clips"][0]["entries"][0]["overrides"]');
    });
  });

  it.effect('refuses layers of a Clip’s own that draw too many pictures', () => {
    return Effect.gen(function* () {
      const json = wallScore({
        Layers: [
          {
            Effects: TOO_MANY,
            Generator: 'Rings',
            Name: 'Base',
          },
        ],
      });

      const refusal = yield* scoreRefusal(json);

      assert.include(refusal, 'the layers draw 54 pictures, and may draw 24: ');
      assert.include(refusal, 'at ["lanes"][0]["clips"][0]["entries"][0]["layers"]');
    });
  });
});
