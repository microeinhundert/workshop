import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect } from 'effect';
import { CliError } from 'effect/cli';

import { GapColumnMisplaced, ProgrammerTargetUnnamed, RailTravelRefused } from '#src/features/remote/model/remote-failures.ts';
import { againstStage } from '#tests/helpers/remote-stage.ts';

/**
 * The failure of a `set-lasers` whose flag has a value it does not take.
 */
const refusedFlag = (option: string, value: string, expected: string) => {
  return CliError.ShowHelp.make({
    commandPath: ['remote', 'set-lasers'],
    errors: [
      CliError.InvalidValue.make({
        expected,
        kind: 'flag',
        option,
        value,
      }),
    ],
  });
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Programmer commands of the trusses and the lasers', (it) => {
  it.effect('set-trusses and set-lasers program a Rail and a projector as the documented session did', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const trusses = yield* againstStage(['set-trusses', '--rail', '3', '--height', '12', '--tilt', '10'], 200, {});
      const lasers = yield* againstStage(['set-lasers', '--index', '1', '--pattern', 'circle', '--level', '0.5'], 200, {});

      assert.deepStrictEqual(trusses.bodies, [stageCallOf('SetTrusses', session.setTrusses)]);
      assert.deepStrictEqual(lasers.bodies, [stageCallOf('SetLasers', session.setLasers)]);
      assert.deepStrictEqual(lasers.printed, ['programmed the truss', 'programmed the lasers']);
    });
  });

  it.effect('set-trusses programs a Flown batten, and fails with ProgrammerTargetUnnamed where it names none or two', () => {
    return Effect.gen(function* () {
      const flown = yield* againstStage(['set-trusses', '--flown', '19', '--travel', '1'], 200, {});
      const both = yield* againstStage(['set-trusses', '--rail', '0', '--flown', '0', '--height', '8'], 200, {});
      const expected = yield* readJson('{"Command": {"Rails": [], "Flown": [{"Index": 19, "Parameters": {"Travel": {"Travel": 1}}}]}}');
      const failure = yield* Effect.flip(Effect.fromResult(both.result));

      assert.deepStrictEqual(flown.bodies, [stageCallOf('SetTrusses', expected)]);
      deepStrictEqual(
        failure,
        ProgrammerTargetUnnamed.make({
          message: 'Name the truss to program: --rail <0 to 6> or --flown <0 to 19>',
        }),
      );
      assert.deepStrictEqual(both.bodies, []);
    });
  });

  it.effect('set-trusses fails with RailTravelRefused where it gives a Rail a travel, sending nothing', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-trusses', '--rail', '3', '--travel', '0.5'], 200, {});
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RailTravelRefused.make({
          message: 'A Rail stands on the deck and travels nowhere: --travel moves a Flown batten (--flown <0 to 19>)',
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('set-lasers programs a bank, a gap column, or a gap column’s projectors by their bank', () => {
    return Effect.gen(function* () {
      const bank = yield* againstStage(['set-lasers', '--bank', 'wing', '--level', '1'], 200, {});
      const gap = yield* againstStage(['set-lasers', '--gap', '4', '--pattern', 'line'], 200, {});
      const both = yield* againstStage(['set-lasers', '--bank', 'gaps', '--gap', '9', '--phase', '90'], 200, {});

      const expected = yield* Effect.forEach(
        [
          '{"Command": {"Lasers": [{"Bank": {"Bank": "Wing"}, "Parameters": {"Level": {"Values": [1]}}}]}}',
          '{"Command": {"Lasers": [{"Gap": {"Gap": 4}, "Parameters": {"Pattern": {"Pattern": "Line"}}}]}}',
          '{"Command": {"Lasers": [{"Bank": {"Bank": "Gaps"}, "Gap": {"Gap": 9}, "Parameters": {"Phase": {"Values": [90]}}}]}}',
        ],
        readJson,
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        [...bank.bodies, ...gap.bodies, ...both.bodies],
        Array.map(expected, (command) => {
          return stageCallOf('SetLasers', command);
        }),
      );
      assert.deepStrictEqual(both.printed, ['programmed the lasers', 'programmed the lasers', 'programmed the lasers']);
    });
  });

  it.effect('set-lasers fails with ProgrammerTargetUnnamed where it names no projector, or one by its index beside a bank or a gap', () => {
    return Effect.gen(function* () {
      const unnamed = yield* againstStage(['set-lasers', '--level', '1'], 200, {});
      const twice = yield* againstStage(['set-lasers', '--index', '6', '--gap', '0'], 200, {});

      const failures = yield* Effect.forEach(
        [unnamed, twice],
        (run) => {
          return Effect.flip(Effect.fromResult(run.result));
        },
        {
          concurrency: 1,
        },
      );

      const expected = ProgrammerTargetUnnamed.make({
        message: 'Name the lasers to program: --index <0 to 25> for one projector, or --bank <bank> for a bank, --gap <0 to 9> for a gap column’s two, or both',
      });

      deepStrictEqual(failures, [expected, expected]);
      assert.deepStrictEqual([...unnamed.bodies, ...twice.bodies], []);
    });
  });

  it.effect('set-lasers fails with GapColumnMisplaced where it names a gap column in a bank that holds none, sending nothing', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-lasers', '--gap', '3', '--bank', 'upper', '--level', '1'], 200, {});
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        GapColumnMisplaced.make({
          message: 'The gap columns’ projectors are in the bank gaps: give --gap 3 alone or with --bank gaps, not with --bank upper',
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('set-lasers refuses too many beams, a part of a beam and a place that is no number before sending anything', () => {
    return Effect.gen(function* () {
      const runs = yield* Effect.forEach(
        [
          ['set-lasers', '--index', '2', '--beams', '49'],
          ['set-lasers', '--index', '2', '--beams', '1.5'],
          ['set-lasers', '--index', '2', '--pan', 'Infinity'],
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

      deepStrictEqual(failures, [refusedFlag('beams', '49', 'Expected 0 to 48'), refusedFlag('beams', '1.5', 'Expected a whole number'), refusedFlag('pan', 'Infinity', 'Expected a number')]);
      assert.deepStrictEqual(
        Array.flatMap(runs, (run) => {
          return run.bodies;
        }),
        [],
      );
    });
  });

  it.effect('set-lasers places, sizes, turns and moves a figure, and says how it is drawn', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['set-lasers', '--index', '2', '--beams', '12', '--pan', '-10', '--tilt', '5', '--width', '40', '--height', '8', '--roll', '90', '--fill', '0.25', '--phase', '-45', '--color', '0,1,0.5'], 200, {});

      const expected = yield* readJson(
        '{"Command": {"Lasers": [{"Index": 2, "Parameters": {"Beams": {"Values": [12]}, "Pan": {"Values": [-10]}, "Tilt": {"Values": [5]}, "Width": {"Values": [40]}, "Height": {"Values": [8]}, ' +
          '"Roll": {"Values": [90]}, "Fill": {"Values": [0.25]}, "Phase": {"Values": [-45]}, "Color": {"Values": [{"R": 0, "G": 1, "B": 0.5}]}}}]}}',
      );

      assert.deepStrictEqual(bodies, [stageCallOf('SetLasers', expected)]);
    });
  });
});
