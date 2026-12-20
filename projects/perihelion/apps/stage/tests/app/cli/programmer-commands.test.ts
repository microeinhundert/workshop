import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect, Inspectable } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Programmer commands', (it) => {
  it.effect('set-fixtures programs one of a group and one by its id, each as its entry of the documented session', () => {
    return Effect.gen(function* () {
      const ofGroup = yield* againstStage(['set-fixtures', '--group', 'rails', '--index', '3', '--pan', '30', '--tilt', '45', '--dimmer', '1', '--zoom', '12'], 200, {});
      const byId = yield* againstStage(['set-fixtures', '--id', '7', '--shutter', '0'], 200, {});

      // The session's two entries of SetFixtures, one call each.
      const railEntry = yield* readJson('{"Command": {"Fixtures": [{"Group": {"Group": "Rails"}, "Index": {"Index": 3}, "Parameters": {"Pan": {"Pan": 30}, "Tilt": {"Tilt": 45}, "Dimmer": {"Dimmer": 1}, "Zoom": {"Zoom": 12}}}]}}');

      const idEntry = yield* readJson('{"Command": {"Fixtures": [{"Id": {"Id": 7}, "Parameters": {"Shutter": {"Shutter": 0}}}]}}');

      assert.deepStrictEqual(ofGroup.bodies, [stageCallOf('SetFixtures', railEntry)]);
      assert.deepStrictEqual(byId.bodies, [stageCallOf('SetFixtures', idEntry)]);
      assert.deepStrictEqual(byId.printed, ['programmed the Fixtures', 'programmed the Fixtures']);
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

      const unnamedMessage = 'Name the Fixtures to program: --id <0 to 383> for one, or --group <group> for a whole group, with --index <n> for one of it';

      assert.deepStrictEqual(
        Array.map(failures, (failure) => {
          return `${failure._tag}: ${failure.message}`;
        }),
        [`ProgrammerTargetUnnamed: ${unnamedMessage}`, `ProgrammerTargetUnnamed: ${unnamedMessage}`, `ProgrammerTargetUnnamed: ${unnamedMessage}`],
      );
      assert.deepStrictEqual([...unnamed.bodies, ...twice.bodies, ...indexAlone.bodies], []);
    });
  });

  it.effect('set-trusses and set-lasers program a Rail and a projector as the documented session did', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const trusses = yield* againstStage(['set-trusses', '--rail', '3', '--height', '12', '--tilt', '10'], 200, {});
      const lasers = yield* againstStage(['set-lasers', '--index', '1', '--pattern', 'comb', '--level', '0.5'], 200, {});

      assert.deepStrictEqual(trusses.bodies, [stageCallOf('SetTrusses', session.setTrusses)]);
      assert.deepStrictEqual(lasers.bodies, [stageCallOf('SetLasers', session.setLasers)]);
      assert.deepStrictEqual(lasers.printed, ['programmed the truss', 'programmed laser 1']);
    });
  });

  it.effect('set-trusses programs a Flown batten, and fails with ProgrammerTargetUnnamed where it names none or two', () => {
    return Effect.gen(function* () {
      const flown = yield* againstStage(['set-trusses', '--flown', '19', '--travel', '1'], 200, {});
      const both = yield* againstStage(['set-trusses', '--rail', '0', '--flown', '0', '--height', '8'], 200, {});
      const expected = yield* readJson('{"Command": {"Rails": [], "Flown": [{"Index": 19, "Parameters": {"Travel": {"Travel": 1}}}]}}');
      const failure = yield* Effect.flip(Effect.fromResult(both.result));

      assert.deepStrictEqual(flown.bodies, [stageCallOf('SetTrusses', expected)]);
      assert.strictEqual(failure.message, 'Name the truss to program: --rail <0 to 6> or --flown <0 to 19>');
      assert.deepStrictEqual(both.bodies, []);
    });
  });

  it.effect('set-lasers programs the answer Cue’s look and its switch', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['set-lasers', '--index', '2', '--cue', 'sheet', '--cue-level', '1', '--no-cued', '--cue-phase', '90', '--phase', '-45', '--color', '0,1,0.5'], 200, {});

      const expected = yield* readJson(
        '{"Command": {"Lasers": [{"Index": 2, "Parameters": {"Cue": {"Cue": "Sheet"}, "CueLevel": {"CueLevel": 1}, "bIsCued": {"bIsCued": false}, ' +
          '"CuePhase": {"CuePhase": 90}, "Phase": {"Phase": -45}, "Color": {"Color": {"R": 0, "G": 1, "B": 0.5, "A": 1}}}}]}}',
      );

      assert.deepStrictEqual(bodies, [stageCallOf('SetLasers', expected)]);
    });
  });

  it.effect('set-show programs the fields given, by group, and leaves out every group none of whose fields is given', () => {
    return Effect.gen(function* () {
      const actAndColour = yield* againstStage(['set-show', '--act', '4', '--primary', '1,0.1,0.05', '--flames-at', '61'], 200, {});
      const screensAndBaffles = yield* againstStage(['set-show', '--look', 'amber-stripes', '--motif-level', '0.5', '--no-baffles'], 200, {});

      const first = yield* readJson('{"Command": {"Clock": {"Act": {"Act": 4}}, "Palette": {"Primary": {"Primary": {"R": 1, "G": 0.1, "B": 0.05, "A": 1}}}, "Effects": {"Flames": {"StartSeconds": {"StartSeconds": 61}}}}}');

      const second = yield* readJson('{"Command": {"Screens": {"Look": {"Look": "AmberStripes"}, "MotifLevel": {"MotifLevel": 0.5}}, "bAreBafflesFlownIn": {"bAreBafflesFlownIn": false}}}');

      assert.deepStrictEqual(actAndColour.bodies, [stageCallOf('SetShow', first)]);
      assert.deepStrictEqual(screensAndBaffles.bodies, [stageCallOf('SetShow', second)]);
    });
  });

  it.effect('refuses a colour outside 0 to 1 before sending anything', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-show', '--primary', '2,0,0'], 200, {});

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'ShowHelp');
      assert.include(Inspectable.toStringUnknown(failure), 'Expected a value between 0 and 1');
      assert.deepStrictEqual(bodies, []);
    });
  });
});
