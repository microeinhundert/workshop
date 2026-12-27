import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Number, Schema, String } from 'effect';

import { WireFixtures } from '#src/shared/api/programmer-wire.ts';
import { WireScreenPresets, WireScreens } from '#src/shared/api/screens-wire.ts';
import { WireColourPresetRemoval, WireColourPresets } from '#src/shared/api/stage-wire.ts';
import { ColourPresetRemoval, ColourPresetsCommand } from '#src/shared/model/colour-preset.ts';
import { FixturesCommand } from '#src/shared/model/fixtures-command.ts';
import { ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';
import { ScreensCommand } from '#src/shared/model/screens-command.ts';
import { requireConstant, requireDefinitions } from '#tests/helpers/cpp-constants.ts';
import { stageSources } from '#tests/helpers/stage-sources.ts';

/**
 * A command of the rails' dimmers.
 */
const railsWith = (dimmer: Schema.Json) => {
  return {
    fixtures: [
      {
        group: 'rails',
        parameters: {
          dimmer,
        },
      },
    ],
  };
};

/**
 * A command of a phaser of as many steps and phases.
 */
const phaserOf = (steps: number, phases: number) => {
  return railsWith({
    phaser: {
      phases: Array.replicate(0, phases),
      steps: Array.replicate(
        {
          value: 1,
        },
        steps,
      ),
    },
  });
};

/**
 * A name of as many characters.
 */
const nameOf = (length: number) => {
  return String.repeat('N', length);
};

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
 * Colour presets of as many names, the first given twice, once in small letters: that takes no place of its own.
 */
const colourPresets = (count: number) => {
  const names = Array.makeBy(count, (index) => {
    return `Preset ${index}`;
  });

  return {
    presets: Array.map(Array.append(names, 'preset 0'), (name) => {
      return {
        color: {
          blue: 0,
          green: 0,
          red: 1,
        },
        name,
      };
    }),
  };
};

/**
 * Screen presets of as many names.
 */
const screenPresets = (count: number) => {
  return {
    presets: Array.makeBy(count, (index) => {
      return {
        layers: [layerOf('Base')],
        name: `Preset ${index}`,
      };
    }),
  };
};

/**
 * Where a command of the client is held to one of the stage's limits: the stage's constant, a command with as many of
 * what it counts, the step past it, and the schemas an application and the wire hold the command to.
 */
interface Limited {
  readonly client: Schema.Top;
  readonly constant: string;
  readonly counted: string;
  readonly past: -1 | 1;
  readonly takes: (count: number) => Schema.Json;
  readonly wire: Schema.Top;
}

/**
 * Every limit of the Desk's names, presets, spreads and phasers.
 */
const LIMITS: readonly Limited[] = [
  {
    client: FixturesCommand,
    constant: 'SpreadLimits::MostValues',
    counted: 'values of a spread',
    past: 1,
    takes: (count) => {
      return railsWith({
        values: Array.replicate(1, count),
      });
    },
    wire: WireFixtures,
  },
  {
    client: FixturesCommand,
    constant: 'SpreadLimits::MostSteps',
    counted: 'steps of a phaser',
    past: 1,
    takes: (count) => {
      return phaserOf(count, 1);
    },
    wire: WireFixtures,
  },
  {
    client: FixturesCommand,
    constant: 'SpreadLimits::FewestSteps',
    counted: 'steps of a phaser at least',
    past: -1,
    takes: (count) => {
      return phaserOf(count, 1);
    },
    wire: WireFixtures,
  },
  {
    client: FixturesCommand,
    constant: 'SpreadLimits::MostPhases',
    counted: 'phases of a phaser',
    past: 1,
    takes: (count) => {
      return phaserOf(2, count);
    },
    wire: WireFixtures,
  },
  {
    client: ColourPresetsCommand,
    constant: 'FColorPresets::MostStored',
    counted: 'colour presets',
    past: 1,
    takes: colourPresets,
    wire: WireColourPresets,
  },
  {
    client: ScreenPresetsCommand,
    constant: 'FScreenPresets::MostStored',
    counted: 'screen presets',
    past: 1,
    takes: screenPresets,
    wire: WireScreenPresets,
  },
  {
    client: ColourPresetRemoval,
    constant: 'Names::Longest',
    counted: 'characters of a colour preset',
    past: 1,
    takes: (count) => {
      return {
        names: [nameOf(count)],
      };
    },
    wire: WireColourPresetRemoval,
  },
  {
    client: ScreensCommand,
    constant: 'Names::Longest',
    counted: 'characters of a screen preset',
    past: 1,
    takes: (count) => {
      return {
        uses: [
          {
            preset: nameOf(count),
          },
        ],
      };
    },
    wire: WireScreens,
  },
  {
    client: ScreensCommand,
    constant: 'Names::Longest',
    counted: 'characters of a layer',
    past: 1,
    takes: (count) => {
      return {
        uses: [
          {
            layers: [layerOf(nameOf(count))],
          },
        ],
      };
    },
    wire: WireScreens,
  },
];

layer(NodeServices.layer)('The client against the limits of the stage’s names, presets, spreads and phasers', (it) => {
  it.effect.each(LIMITS)('takes as many $counted as the stage, and not one past it', ({ client, constant, past, takes, wire }) => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const definitions = yield* Effect.fromResult(requireDefinitions(sources));
      const values = yield* Effect.fromResult(requireConstant(definitions, constant));
      const limit = Number.sumAll(values);
      const isClients = Schema.is(client);
      const isWires = Schema.is(wire);

      assert.isAbove(limit, 0);
      assert.deepStrictEqual([isClients(takes(limit)), isWires(takes(limit))], [true, true]);
      assert.deepStrictEqual([isClients(takes(limit + past)), isWires(takes(limit + past))], [false, false]);
    });
  });
});
