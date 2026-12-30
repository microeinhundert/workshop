import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect } from 'effect';
import { CliError } from 'effect/cli';

import { ProgrammerTargetUnnamed } from '#src/features/remote/model/remote-failures.ts';
import { againstStage, LOOKING, PLAYED_AS_ASKED, STILL_LOOKING } from '#tests/helpers/remote-stage.ts';

/**
 * Every flag of `set-screens` that says where and how a preset shows, with a value each.
 */
const EVERY_FLAG = [
  'set-screens',
  '--preset',
  'House',
  '--surfaces',
  'battens',
  '--override',
  '{"name": "Rings", "level": 0.5}',
  '--frame',
  'panel',
  '--fit',
  'mirror',
  '--phase-across',
  '360',
  '--no-back-flipped',
  '--resynced',
  '--crossing',
  'dip',
  '--crossing-beats',
  '8',
  '--crossing-start',
  'bar',
  '--order',
  'lines',
  '--every',
  '2',
  '--offset',
  '1',
  '--blocks',
  '2',
  '--wings',
  '2',
  '--groups',
  '3',
];

/**
 * What a person reads where the flags give no picture, or two.
 */
const UNNAMED = 'Say what the panels show: --preset <name> for a stored picture, or --layer <json> for each layer of one of your own, 1 to 4, the lowest first';

/**
 * Layers the flag refuses, each with what it asks for.
 */
const REFUSED: readonly {
  readonly expected: string;
  readonly value: string;
}[] = [
  { expected: 'Expected a value for generator', value: '{"name": "Rings"}' },
  { expected: 'Expected no such field for colour', value: '{"name": "Rings", "generator": "rings", "colour": "red"}' },
  { expected: 'Expected no such field for palette 0 alpha', value: '{"name": "Rings", "generator": "rings", "palette": [{"red": 1, "green": 0, "blue": 0, "alpha": 1}]}' },
  { expected: 'Expected 0 to 1 for level', value: '{"name": "Rings", "generator": "rings", "level": 2}' },
  { expected: 'Expected no such field for effects 0 amount', value: '{"name": "Rings", "generator": "rings", "effects": [{"kind": "invert", "amount": 1}]}' },
];

/**
 * The flags of `set-screens` that repeat, each with the most it takes and a value it takes.
 */
const PAST_THE_MOST = [
  { most: 4, option: 'layer', value: '{"name": "Rings", "generator": "rings"}' },
  { most: 16, option: 'override', value: '{"name": "Rings", "level": 0.5}' },
];

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('The screens’ command', (it) => {
  it.effect('set-screens shows layers of its own, the lowest first, and says where to read of the flashes while the stage is still looking', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(
        ['set-screens', '--layer', '{"name": "Sky", "generator": "aurora"}', '--layer', '{"name": "Rings", "generator": "rings", "count": 6, "blend": "screen", "effects": [{"kind": "echo", "count": 3}]}'],
        200,
        STILL_LOOKING,
      );

      const expected = yield* readJson(`{"Command": {"Uses": [{"Layers": [
        {"Name": "Sky", "Generator": "Aurora"},
        {"Name": "Rings", "Generator": "Rings","Count": {"Values": [6]}, "Blend": {"Blend": "Screen"}, "Effects": [{"Kind": "Echo", "Count": {"Values": [3]}}]}
      ]}]}}`);

      assert.deepStrictEqual(bodies, [stageCallOf('SetScreens', expected)]);
      assert.deepStrictEqual(printed, ['programmed the screens', LOOKING]);
    });
  });

  it.effect('set-screens shows a preset on some of the panels, with every flag', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(EVERY_FLAG, 200, PLAYED_AS_ASKED);

      const expected = yield* readJson(`{"Command": {"Uses": [{
        "Preset": "House", "Surfaces": "Battens", "Overrides": [{"Name": "Rings", "Level": {"Values": [0.5]}}],
        "Frame": "Panel", "Fit": "Mirror", "PhaseAcross": 360, "bIsBackFlipped": false, "bIsResynced": true,
        "Crossing": {"Kind": "Dip", "Beats": 8, "Start": "Bar"},
        "Selection": {"Order": "Lines", "Every": 2, "Offset": 1, "Blocks": 2, "Wings": 2, "Groups": 3}
      }]}}`);

      assert.deepStrictEqual(bodies, [stageCallOf('SetScreens', expected)]);
    });
  });

  it.effect('set-screens fails with ProgrammerTargetUnnamed where it gives no picture, or both a preset and layers, sending nothing', () => {
    return Effect.gen(function* () {
      const neither = yield* againstStage(['set-screens', '--surfaces', 'wall'], 200, PLAYED_AS_ASKED);
      const both = yield* againstStage(['set-screens', '--preset', 'House', '--layer', '{"name": "Sky", "generator": "aurora"}'], 200, PLAYED_AS_ASKED);

      const expected = ProgrammerTargetUnnamed.make({
        message: UNNAMED,
      });

      const withoutPicture = yield* Effect.flip(Effect.fromResult(neither.result));
      const withTwoPictures = yield* Effect.flip(Effect.fromResult(both.result));

      deepStrictEqual(withoutPicture, expected);
      deepStrictEqual(withTwoPictures, expected);
      assert.deepStrictEqual([...neither.bodies, ...both.bodies], []);
    });
  });

  it.effect.each(PAST_THE_MOST)('set-screens refuses more than $most of --$option, sending nothing', ({ most, option, value }) => {
    return Effect.gen(function* () {
      const given = Array.flatten(Array.replicate([`--${option}`, value], most + 1));

      const { bodies, result } = yield* againstStage(['set-screens', '--preset', 'House', ...given], 200, PLAYED_AS_ASKED);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-screens'],
          errors: [
            CliError.InvalidValue.make({
              expected: `at most ${most} values`,
              kind: 'flag',
              option,
              value: `${most + 1} occurrences`,
            }),
          ],
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect.each(REFUSED)('a layer’s flag refuses $value', ({ expected, value }) => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-screens', '--layer', value], 200, PLAYED_AS_ASKED);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-screens'],
          errors: [
            CliError.InvalidValue.make({
              expected,
              kind: 'flag',
              option: 'layer',
              value,
            }),
          ],
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('set-screens says how many pictures the layers draw where they draw too many, and nothing else, sending nothing', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(
        ['set-screens', '--layer', '{"name": "Sky", "generator": "aurora"}', '--layer', '{"name": "Rings", "generator": "rings", "effects": [{"kind": "echo", "count": 8}, {"kind": "split"}]}'],
        200,
        PLAYED_AS_ASKED,
      );

      const { message } = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(
        message,
        'The stage cannot take this SetScreens: the layers draw 25 pictures, and may draw 24: one for each layer, more for a drawing, times its echoes, times three where a split or a glitch parts its colours, times three where a posterise cuts its light into steps, and one or more for a mask, times its echoes. Take out a layer, a mask, an echo, a split, a glitch or a posterise, or lower the count of an echo\n  at ["uses"][0]["layers"]',
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('release lets go of the screens', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['release', '--channel', 'screens'], 200, {});
      const expected = yield* readJson('{"Command": {"Channels": ["Screens"]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('Release', expected)]);
    });
  });
});
