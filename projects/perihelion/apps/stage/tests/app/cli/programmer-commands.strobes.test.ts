import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';
import { CliError } from 'effect/cli';

import { ProgrammerTargetUnnamed } from '#src/shared/model/stage-failures.ts';
import { againstStage, FLICKER_LIMITED, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Programmer commands of the strobes', (it) => {
  it.effect('set-strobes programs a row as the documented session did, and the whole field where it names none', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const row = yield* againstStage(['set-strobes', '--row', '0', '--intensity', '1', '--mode', 'flash', '--rate', '2', '--flash-seconds', '0.04'], 200, PLAYED_AS_ASKED);
      const whole = yield* againstStage(['set-strobes', '--spread-along', '-1.5', '--segments', '65', '--color', '1,0,0'], 200, FLICKER_LIMITED);

      const everyStrobe = yield* readJson('{"Command": {"Strobes": [{"Parameters": {"SpreadAlong": {"SpreadAlong": -1.5}, "Segments": {"Segments": 65}, "Color": {"Color": {"R": 1, "G": 0, "B": 0, "A": 1}}}}]}}');

      assert.deepStrictEqual(row.bodies, [stageCallOf('SetStrobes', session.setStrobes)]);
      assert.deepStrictEqual(whole.bodies, [stageCallOf('SetStrobes', everyStrobe)]);
      assert.deepStrictEqual(whole.printed, ['programmed the strobes', 'programmed the strobes', 'the stage leaves out flashes of this, to keep to its limit on flicker (get-state prints it)']);
    });
  });

  it.effect('set-strobes programs one strobe by its index, or by the row and the column it stands in', () => {
    return Effect.gen(function* () {
      const byIndex = yield* againstStage(['set-strobes', '--index', '55', '--mode', 'steady'], 200, PLAYED_AS_ASKED);
      const byPlace = yield* againstStage(['set-strobes', '--row', '7', '--column', '6', '--mode', 'steady'], 200, PLAYED_AS_ASKED);
      const indexed = yield* readJson('{"Command": {"Strobes": [{"Index": {"Index": 55}, "Parameters": {"Mode": {"Mode": "Steady"}}}]}}');
      const placed = yield* readJson('{"Command": {"Strobes": [{"Row": {"Row": 7}, "Column": {"Column": 6}, "Parameters": {"Mode": {"Mode": "Steady"}}}]}}');

      assert.deepStrictEqual([...byIndex.bodies, ...byPlace.bodies], [stageCallOf('SetStrobes', indexed), stageCallOf('SetStrobes', placed)]);
      assert.deepStrictEqual(byPlace.printed, ['programmed the strobes', 'programmed the strobes']);
    });
  });

  it.effect('set-strobes fails with ProgrammerTargetUnnamed where it names a strobe by its index beside a row or a column, sending nothing', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-strobes', '--index', '3', '--row', '0', '--intensity', '1'], 200, PLAYED_AS_ASKED);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ProgrammerTargetUnnamed.make({
          message: 'Name the strobes to program one way: --index <0 to 55> for one, --row <0 to 7> and --column <0 to 6> for a row, a column or the one where they cross, or none of them for the whole field',
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('set-strobes refuses a fourth flash a second before sending anything', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-strobes', '--rate', '4'], 200, PLAYED_AS_ASKED);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-strobes'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected 0 to 3',
              kind: 'flag',
              option: 'rate',
              value: '4',
            }),
          ],
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });
});
