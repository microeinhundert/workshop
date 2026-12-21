import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect } from 'effect';
import { CliError } from 'effect/cli';

import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Programmer commands', (it) => {
  it.effect('set-fixtures programs one of a group as the documented session did, and one by its id', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const ofGroup = yield* againstStage(['set-fixtures', '--group', 'rails', '--index', '3', '--pan', '30', '--tilt', '45', '--dimmer', '1'], 200, {});
      const byId = yield* againstStage(['set-fixtures', '--id', '7', '--shutter', '0'], 200, {});
      const idEntry = yield* readJson('{"Command": {"Fixtures": [{"Id": {"Id": 7}, "Parameters": {"Shutter": {"Shutter": 0}}}]}}');

      assert.deepStrictEqual(ofGroup.bodies, [stageCallOf('SetFixtures', session.setFixtures)]);
      assert.deepStrictEqual(byId.bodies, [stageCallOf('SetFixtures', idEntry)]);
      assert.deepStrictEqual(byId.printed, ['programmed the Fixtures', 'programmed the Fixtures']);
    });
  });

  it.effect('set-fixtures programs every channel of a moving head, each framing blade by its edge as insertion,angle', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(
        [
          'set-fixtures',
          '--group',
          'gap-columns',
          '--index',
          '113',
          '--pan=-270',
          '--tilt',
          '135',
          '--move-speed',
          '0.5',
          '--dimmer',
          '1',
          '--shutter',
          '1',
          '--shutter-mode',
          'random-strobe',
          '--strobe-rate',
          '20',
          '--cyan',
          '0.25',
          '--magenta',
          '0.5',
          '--yellow',
          '0.75',
          '--cto',
          '0.1',
          '--color-wheel',
          '2.5',
          '--zoom',
          '55',
          '--focus-distance',
          '100',
          '--iris',
          '0.5',
          '--light-frost',
          '0.2',
          '--heavy-frost',
          '0',
          '--rotating-gobo',
          '6',
          '--rotating-gobo-angle',
          '720',
          '--rotating-gobo-speed=-600',
          '--static-gobo',
          '3.5',
          '--static-gobo-speed',
          '10',
          '--animation-wheel',
          '1',
          '--animation-wheel-speed=-360',
          '--prism',
          'linear',
          '--prism-angle=-45',
          '--prism-speed',
          '600',
          '--blade-top=0.5,-30',
          '--blade-bottom',
          '0,30',
          '--framing-rotation',
          '60',
        ],
        200,
        {},
      );

      const expected = yield* readJson(`{"Command": {"Fixtures": [{"Group": {"Group": "GapColumns"}, "Index": {"Index": 113}, "Parameters": {
        "Pan": {"Pan": -270}, "Tilt": {"Tilt": 135}, "MoveSpeed": {"MoveSpeed": 0.5}, "Dimmer": {"Dimmer": 1}, "Shutter": {"Shutter": 1},
        "ShutterMode": {"ShutterMode": "RandomStrobe"}, "StrobeRate": {"StrobeRate": 20}, "Cyan": {"Cyan": 0.25}, "Magenta": {"Magenta": 0.5},
        "Yellow": {"Yellow": 0.75}, "Cto": {"Cto": 0.1}, "ColorWheel": {"ColorWheel": 2.5}, "Zoom": {"Zoom": 55}, "FocusDistance": {"FocusDistance": 100},
        "Iris": {"Iris": 0.5}, "LightFrost": {"LightFrost": 0.2}, "HeavyFrost": {"HeavyFrost": 0}, "RotatingGobo": {"RotatingGobo": 6},
        "RotatingGoboAngle": {"RotatingGoboAngle": 720}, "RotatingGoboSpeed": {"RotatingGoboSpeed": -600}, "StaticGobo": {"StaticGobo": 3.5},
        "StaticGoboSpeed": {"StaticGoboSpeed": 10}, "AnimationWheel": {"AnimationWheel": 1}, "AnimationWheelSpeed": {"AnimationWheelSpeed": -360},
        "Prism": {"Prism": "Linear"}, "PrismAngle": {"PrismAngle": -45}, "PrismSpeed": {"PrismSpeed": 600},
        "Framing": [{"Insertion": {"Insertion": 0.5}, "Angle": {"Angle": -30}}, {}, {"Insertion": {"Insertion": 0}, "Angle": {"Angle": 30}}],
        "FramingRotation": {"FramingRotation": 60}
      }}]}}`);

      assert.deepStrictEqual(bodies, [stageCallOf('SetFixtures', expected)]);
    });
  });

  it.effect('set-fixtures refuses a head past the last of its group before sending anything, naming the group’s heads', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-fixtures', '--group', 'apron', '--index', '55', '--dimmer', '1'], 200, {});
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'RemoteRequestFailed');
      assert.include(failure.message, 'index 55 is past the last head of apron, whose 55 heads are 0 to 54');
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('set-fixtures programs a whole group, its colour typed as red,green,blue', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['set-fixtures', '--group', 'flown-rear', '--color', '0.25,0,1'], 200, {});
      const expected = yield* readJson('{"Command": {"Fixtures": [{"Group": {"Group": "FlownRear"}, "Parameters": {"Color": {"Color": {"R": 0.25, "G": 0, "B": 1, "A": 1}}}}]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetFixtures', expected)]);
    });
  });

  it.effect('set-fixtures fails with ProgrammerTargetUnnamed where it names no Fixture or names one twice, sending nothing', () => {
    return Effect.gen(function* () {
      const unnamed = yield* againstStage(['set-fixtures', '--dimmer', '1'], 200, {});
      const twice = yield* againstStage(['set-fixtures', '--id', '7', '--group', 'apron'], 200, {});
      const indexAlone = yield* againstStage(['set-fixtures', '--index', '3'], 200, {});

      const failures = yield* Effect.forEach(
        [unnamed, twice, indexAlone],
        (run) => {
          return Effect.flip(Effect.fromResult(run.result));
        },
        {
          concurrency: 1,
        },
      );

      const unnamedMessage = 'Name the Fixtures to program: --id <0 to 497> for one, or --group <group> for a whole group, with --index <n> for one of it';

      assert.deepStrictEqual(
        Array.map(failures, (failure) => {
          return `${failure._tag}: ${failure.message}`;
        }),
        [`ProgrammerTargetUnnamed: ${unnamedMessage}`, `ProgrammerTargetUnnamed: ${unnamedMessage}`, `ProgrammerTargetUnnamed: ${unnamedMessage}`],
      );
      assert.deepStrictEqual([...unnamed.bodies, ...twice.bodies, ...indexAlone.bodies], []);
    });
  });

  it.effect('set-show programs the fields given, by group, and leaves out every group none of whose fields is given', () => {
    return Effect.gen(function* () {
      const actAndColour = yield* againstStage(['set-show', '--act', '4', '--primary', '1,0.1,0.05', '--flames-at', '61'], 200, {});
      const screensAndBaffles = yield* againstStage(['set-show', '--look', 'amber-stripes', '--motif-level', '0.5', '--wall-level', '0.035', '--no-baffles'], 200, {});
      const tempo = yield* againstStage(['set-show', '--tempo', '300'], 200, {});

      const first = yield* readJson('{"Command": {"Clock": {"Act": {"Act": 4}}, "Palette": {"Primary": {"Primary": {"R": 1, "G": 0.1, "B": 0.05, "A": 1}}}, "Effects": {"Flames": {"StartSeconds": {"StartSeconds": 61}}}}}');

      const second = yield* readJson('{"Command": {"Screens": {"Look": {"Look": "AmberStripes"}, "MotifLevel": {"MotifLevel": 0.5}, "WallLevel": {"WallLevel": 0.035}}, "bAreBafflesFlownIn": {"bAreBafflesFlownIn": false}}}');

      assert.deepStrictEqual(actAndColour.bodies, [stageCallOf('SetShow', first)]);
      assert.deepStrictEqual(screensAndBaffles.bodies, [stageCallOf('SetShow', second)]);
      assert.deepStrictEqual(tempo.bodies, [
        stageCallOf('SetShow', {
          Command: {
            Clock: {
              Tempo: {
                Tempo: 300,
              },
            },
          },
        }),
      ]);
    });
  });

  it.effect('refuses a colour outside 0 to 1, a tempo past 300 and a blade angle past 30 before sending anything, showing the help', () => {
    return Effect.gen(function* () {
      const runs = yield* Effect.forEach(
        [
          ['set-show', '--primary', '2,0,0'],
          ['set-show', '--tempo', '301'],
          ['set-fixtures', '--id', '0', '--blade-left', '0.5,31'],
        ],
        (args) => {
          return againstStage(args, 200, {});
        },
        {
          concurrency: 1,
        },
      );

      const failures = yield* Effect.forEach(
        runs,
        (run) => {
          return Effect.flip(Effect.fromResult(run.result));
        },
        {
          concurrency: 1,
        },
      );

      deepStrictEqual(failures, [
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-show'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected 0 to 1\n  at ["red"]',
              kind: 'flag',
              option: 'primary',
              value: '2,0,0',
            }),
          ],
        }),
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-show'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected 0 to 300',
              kind: 'flag',
              option: 'tempo',
              value: '301',
            }),
          ],
        }),
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-fixtures'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected -30 to 30\n  at ["angle"]',
              kind: 'flag',
              option: 'blade-left',
              value: '0.5,31',
            }),
          ],
        }),
      ]);
      assert.deepStrictEqual(
        Array.flatMap(runs, (run) => {
          return run.bodies;
        }),
        [],
      );
    });
  });

  it.effect('tells a person a value out of range by its flag, the value and the range, under the help', () => {
    return Effect.gen(function* () {
      const { bodies, errored } = yield* againstStage(['set-fixtures', '--id', '0', '--dimmer', '2'], 200, {});

      assert.deepStrictEqual(errored, ['\nERROR\n  Invalid value for flag --dimmer: "2". Expected 0 to 1']);
      assert.deepStrictEqual(bodies, []);
    });
  });
});
