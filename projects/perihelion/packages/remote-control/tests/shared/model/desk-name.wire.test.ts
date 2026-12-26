import { assert, describe, it } from '@effect/vitest';
import { Array, Schema, String } from 'effect';

import { WireFixtures } from '#src/shared/api/programmer-wire.ts';
import { WireScreenPresetRemoval, WireScreenPresets, WireScreens } from '#src/shared/api/screens-wire.ts';
import { WireColourPresetRemoval, WireColourPresets } from '#src/shared/api/stage-wire.ts';

/**
 * Names the stage refuses: none, a figure or a space first, a character it does not take, and one character too many.
 */
const REFUSED_NAMES = ['', '1st', ' House', 'House!', 'Häuser', String.repeat('N', 33)];

/**
 * A layer of the screens' content under a name.
 */
const layerOf = (name: string) => {
  return {
    generator: 'rings',
    name,
  };
};

/**
 * Every place of a command that gives a name of the Desk: the schema the client writes the command with, and the
 * command with a name there.
 */
const NAMED = [
  {
    place: 'a colour preset to store',
    takes: (name: string) => {
      return {
        presets: [
          {
            color: {
              blue: 0,
              green: 0,
              red: 1,
            },
            name,
          },
        ],
      };
    },
    wire: WireColourPresets,
  },
  {
    place: 'a colour preset to remove',
    takes: (name: string) => {
      return {
        names: [name],
      };
    },
    wire: WireColourPresetRemoval,
  },
  {
    place: 'the preset a colour follows',
    takes: (name: string) => {
      return {
        fixtures: [
          {
            parameters: {
              color: {
                preset: name,
              },
            },
          },
        ],
      };
    },
    wire: WireFixtures,
  },
  {
    place: 'a screen preset to store',
    takes: (name: string) => {
      return {
        presets: [
          {
            layers: [layerOf('Base')],
            name,
          },
        ],
      };
    },
    wire: WireScreenPresets,
  },
  {
    place: 'a screen preset to remove',
    takes: (name: string) => {
      return {
        names: [name],
      };
    },
    wire: WireScreenPresetRemoval,
  },
  {
    place: 'the preset a use shows',
    takes: (name: string) => {
      return {
        uses: [
          {
            preset: name,
          },
        ],
      };
    },
    wire: WireScreens,
  },
  {
    place: 'a layer',
    takes: (name: string) => {
      return {
        uses: [
          {
            layers: [layerOf(name)],
          },
        ],
      };
    },
    wire: WireScreens,
  },
  {
    place: 'the layer an override changes',
    takes: (name: string) => {
      return {
        uses: [
          {
            overrides: [
              {
                name,
              },
            ],
            preset: 'House',
          },
        ],
      };
    },
    wire: WireScreens,
  },
];

describe('The names of the Desk in the commands the client writes', () => {
  it.each(NAMED)('writes no name the stage would refuse for $place', ({ takes, wire }) => {
    const isWritten = Schema.is<Schema.Top>(wire);

    const written = Array.filter(['House red', ...REFUSED_NAMES], (name) => {
      return isWritten(takes(name));
    });

    assert.deepStrictEqual(written, ['House red']);
  });
});
