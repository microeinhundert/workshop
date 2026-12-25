import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { refusalAt } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Inspectable, Option, String } from 'effect';
import { CliError } from 'effect/cli';

import { ProgrammerTargetUnnamed, RemoteRequestFailed } from '#src/shared/model/stage-failures.ts';
import { againstStage, FLICKER_LIMITED, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Programmer commands', (it) => {
  it.effect('set-fixtures programs one of a group as the documented session did, and one by its id', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const ofGroup = yield* againstStage(['set-fixtures', '--group', 'rails', '--index', '3', '--pan', '30', '--tilt', '45', '--dimmer', '1'], 200, PLAYED_AS_ASKED);
      const byId = yield* againstStage(['set-fixtures', '--id', '7', '--shutter', '0'], 200, PLAYED_AS_ASKED);
      const idEntry = yield* readJson('{"Command": {"Fixtures": [{"Id": {"Id": 7}, "Parameters": {"Shutter": {"Shutter": 0}}}]}}');

      assert.deepStrictEqual(ofGroup.bodies, [stageCallOf('SetFixtures', session.setFixtures)]);
      assert.deepStrictEqual(byId.bodies, [stageCallOf('SetFixtures', idEntry)]);
      assert.deepStrictEqual(byId.printed, ['programmed the Fixtures', 'programmed the Fixtures']);
    });
  });

  it.effect('set-fixtures and set-show say so where the stage leaves out flashes of what they ask for', () => {
    return Effect.gen(function* () {
      yield* againstStage(['set-fixtures', '--group', 'rails', '--shutter-mode', 'strobe', '--strobe-rate', '20'], 200, FLICKER_LIMITED);

      const { printed } = yield* againstStage(['set-show', '--wall-level', '1'], 200, FLICKER_LIMITED);
      const limited = 'the stage leaves out flashes of this, to keep to its limit on flicker (get-state prints it)';

      assert.deepStrictEqual(printed, ['programmed the Fixtures', limited, 'programmed the show', limited]);
    });
  });

  it.effect('set-fixtures takes a negative pan after a space or joined with =, and its help asks for neither', () => {
    return Effect.gen(function* () {
      const spaced = yield* againstStage(['set-fixtures', '--id', '7', '--pan', '-90'], 200, PLAYED_AS_ASKED);
      const joined = yield* againstStage(['set-fixtures', '--id', '7', '--pan=-90'], 200, PLAYED_AS_ASKED);
      const help = yield* againstStage(['set-fixtures', '--help'], 200, PLAYED_AS_ASKED);
      const entry = yield* readJson('{"Command": {"Fixtures": [{"Id": {"Id": 7}, "Parameters": {"Pan": {"Pan": -90}}}]}}');
      const written = Inspectable.toStringUnknown(Array.last(help.printed).pipe(Option.getOrElse(Function.constant(''))));

      assert.deepStrictEqual([...spaced.bodies, ...joined.bodies], [stageCallOf('SetFixtures', entry), stageCallOf('SetFixtures', entry)]);
      assert.deepStrictEqual(joined.printed, ['programmed the Fixtures', 'programmed the Fixtures']);
      assert.include(written, '-270 to 270 degrees');
      assert.notInclude(written, 'join a negative');
    });
  });

  it.effect('set-fixtures refuses a head past the last of its group before sending anything, naming the group’s heads', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-fixtures', '--group', 'apron', '--index', '55', '--dimmer', '1'], 200, PLAYED_AS_ASKED);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: String.concat('The stage cannot take this SetFixtures: ', refusalAt(['fixtures', 0, 'index'], 'index 55 is past the last head of apron, whose 55 heads are 0 to 54')),
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('set-fixtures programs a whole group, its colour typed as red,green,blue', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['set-fixtures', '--group', 'flown-rear', '--color', '0.25,0,1'], 200, PLAYED_AS_ASKED);
      const expected = yield* readJson('{"Command": {"Fixtures": [{"Group": {"Group": "FlownRear"}, "Parameters": {"Color": {"Color": {"R": 0.25, "G": 0, "B": 1, "A": 1}}}}]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetFixtures', expected)]);
      assert.deepStrictEqual(printed, ['programmed the Fixtures']);
    });
  });

  it.effect('set-fixtures fails with ProgrammerTargetUnnamed where it names no Fixture or names one twice, sending nothing', () => {
    return Effect.gen(function* () {
      const unnamed = yield* againstStage(['set-fixtures', '--dimmer', '1'], 200, PLAYED_AS_ASKED);
      const twice = yield* againstStage(['set-fixtures', '--id', '7', '--group', 'apron'], 200, PLAYED_AS_ASKED);
      const indexAlone = yield* againstStage(['set-fixtures', '--index', '3'], 200, PLAYED_AS_ASKED);

      const failures = yield* Effect.forEach(
        [unnamed, twice, indexAlone],
        (run) => {
          return Effect.flip(Effect.fromResult(run.result));
        },
        {
          concurrency: 1,
        },
      );

      const expected = ProgrammerTargetUnnamed.make({
        message: 'Name the Fixtures to program: --id <0 to 497> for one, or --group <group> for a whole group, with --index <n> for one of it',
      });

      deepStrictEqual(failures, [expected, expected, expected]);
      assert.deepStrictEqual([...unnamed.bodies, ...twice.bodies, ...indexAlone.bodies], []);
    });
  });

  it.effect('set-show programs the fields given, by group, and leaves out every group none of whose fields is given', () => {
    return Effect.gen(function* () {
      const actAndColour = yield* againstStage(['set-show', '--act', '4', '--primary', '1,0.1,0.05', '--flames-at', '61'], 200, PLAYED_AS_ASKED);
      const screensAndBaffles = yield* againstStage(['set-show', '--look', 'amber-stripes', '--motif-level', '0.5', '--wall-level', '0.035', '--no-baffles'], 200, PLAYED_AS_ASKED);
      const tempo = yield* againstStage(['set-show', '--tempo', '300'], 200, PLAYED_AS_ASKED);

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
      assert.deepStrictEqual(tempo.printed, ['programmed the show', 'programmed the show', 'programmed the show']);
    });
  });

  it.effect('set-show fires the smoke machines’ bed and columns and the confetti cannons each at its own time', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['set-show', '--smoke-bed-at', '30', '--smoke-columns-at', '45', '--confetti-at', '46', '--confetti-pieces', '1000'], 200, PLAYED_AS_ASKED);

      const expected = yield* readJson(
        '{"Command": {"Effects": {"SmokeBed": {"StartSeconds": {"StartSeconds": 30}}, "SmokeColumns": {"StartSeconds": {"StartSeconds": 45}}, "Confetti": {"StartSeconds": {"StartSeconds": 46}}, "ConfettiPieces": {"ConfettiPieces": 1000}}}}',
      );

      assert.deepStrictEqual(bodies, [stageCallOf('SetShow', expected)]);
      assert.deepStrictEqual(printed, ['programmed the show']);
    });
  });

  it.effect('refuses a colour outside 0 to 1, a tempo past 300 and a blade angle past 30 before sending anything, showing the help', () => {
    return Effect.gen(function* () {
      const runs = yield* Effect.forEach(
        [
          ['set-show', '--primary', '2,0,0'],
          ['set-show', '--tempo', '301'],
          ['set-fixtures', '--id', '0', '--blade-left', '0.5', '--blade-left-angle', '31'],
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
              expected: 'Expected 0 to 1 for red',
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
              expected: 'Expected -30 to 30',
              kind: 'flag',
              option: 'blade-left-angle',
              value: '31',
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
      const { bodies, errored } = yield* againstStage(['set-fixtures', '--id', '0', '--dimmer', '2'], 200, PLAYED_AS_ASKED);

      assert.deepStrictEqual(errored, ['\nERROR\n  Invalid value for flag --dimmer: "2". Expected 0 to 1']);
      assert.deepStrictEqual(bodies, []);
    });
  });
});
