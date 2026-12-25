import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';
import { CliError } from 'effect/cli';

import { againstStage, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

/**
 * Texts of a channel's flag it refuses, each with what it asks for.
 */
const REFUSED: readonly (readonly [option: string, value: string, expected: string])[] = [
  ['dimmer', '0/2', 'Expected 0 to 1'],
  ['dimmer', '0/', 'Expected a number'],
  ['dimmer', '{"values": [2]}', 'Expected 0 to 1 for values 0'],
  ['dimmer', '{}', 'a channel takes values, a phaser or a swing'],
  ['dimmer', '{"value": 1}', 'Expected no such field for value'],
  ['dimmer', '{"values": [0, 1], "stepped": true}', 'Expected no such field for stepped'],
  ['dimmer', '{"phaser": {"beat": 2, "steps": [{"value": 0}, {"value": 1}]}}', 'Expected no such field for phaser beat'],
  ['dimmer', '{"phaser": {"steps": [{"value": 0}, {}]}}', 'Expected a value for phaser steps 1 value'],
  ['rotating-gobo', '{"values": [1], "swing": {"steps": [{"value": 0}, {"value": 1}]}}', 'Expected no such field for swing'],
  ['color', '{"values": [{"red": 2, "green": 0, "blue": 0}]}', 'Expected 0 to 1 for values 0 red'],
  ['color', '{"values": [{"red": 1, "green": 0}]}', 'Expected a value for values 0 blue'],
  ['color', 'House/1,0', 'Expected red,green,blue, each a number, such as 1,0.1,0.05'],
];

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('The selections, spreads and phasers of the programmer commands', (it) => {
  it.effect('set-fixtures spreads values over a selection and runs a phaser given as JSON', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(
        [
          'set-fixtures',
          '--group',
          'rails',
          '--dimmer',
          '0/1',
          '--color',
          '1,0,0/House red',
          '--pan=-30/30',
          '--tilt',
          '{"swing": {"beats": 8, "steps": [{"value": -5}, {"value": 5}]}}',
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
          '--mirror-pan',
          '--mirror-tilt',
        ],
        200,
        PLAYED_AS_ASKED,
      );

      const expected = yield* readJson(`{"Command": {"Fixtures": [{"Group": {"Group": "Rails"}, "Parameters": {
        "Dimmer": {"Values": [0, 1]}, "Color": {"Values": [{"R": 1, "G": 0, "B": 0}, {"Preset": "House red"}]}, "Pan": {"Values": [-30, 30]},
        "Tilt": {"Swing": {"Beats": 8, "Steps": [{"Value": -5}, {"Value": 5}]}}
      }, "Selection": {"Order": "Lines", "Every": 2, "Offset": 1, "Blocks": 2, "Wings": 2, "Groups": 3, "bIsPanMirrored": true, "bIsTiltMirrored": true}}]}}`);

      assert.deepStrictEqual(bodies, [stageCallOf('SetFixtures', expected)]);
    });
  });

  it.effect('set-lasers selects among the projectors it names', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['set-lasers', '--bank', 'gaps', '--pan=-10/10', '--beams', '5/9', '--order', 'cells'], 200, {});
      const expected = yield* readJson('{"Command": {"Lasers": [{"Bank": {"Bank": "Gaps"}, "Parameters": {"Pan": {"Values": [-10, 10]}, "Beams": {"Values": [5, 9]}}, "Selection": {"Order": "Cells"}}]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetLasers', expected)]);
    });
  });

  it.effect('refuses a spread or JSON the channel does not take, naming the flag, and sends nothing', () => {
    return Effect.forEach(
      REFUSED,
      ([option, value, expected]) => {
        return Effect.gen(function* () {
          const { bodies, result } = yield* againstStage(['set-fixtures', '--group', 'rails', `--${option}`, value], 200, PLAYED_AS_ASKED);
          const failure = yield* Effect.flip(Effect.fromResult(result));

          deepStrictEqual(
            failure,
            CliError.ShowHelp.make({
              commandPath: ['remote', 'set-fixtures'],
              errors: [
                CliError.InvalidValue.make({
                  expected,
                  kind: 'flag',
                  option,
                  value,
                }),
              ],
            }),
          );
          assert.deepStrictEqual(bodies, []);
        });
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });
});
