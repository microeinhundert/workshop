import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { ProgrammerTargetUnnamed } from '#src/shared/model/stage-failures.ts';
import { againstStage, FLICKER_LIMITED, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Programmer commands of the pixel lines', (it) => {
  it.effect('set-pixel-lines programs a stretch of a line as the documented session did, and every line whole where it names none', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const stretch = yield* againstStage(['set-pixel-lines', '--line', '3', '--from', '20', '--to', '40', '--level', '0.2', '--color', '0,0.4,1'], 200, PLAYED_AS_ASKED);
      const whole = yield* againstStage(['set-pixel-lines', '--source', 'runner', '--speed', '-50', '--second-color', '0,0,0'], 200, FLICKER_LIMITED);
      const everyLine = yield* readJson('{"Command": {"Lines": [{"Parameters": {"Source": {"Source": "Runner"}, "Speed": {"Speed": -50}, "SecondColor": {"SecondColor": {"R": 0, "G": 0, "B": 0, "A": 1}}}}]}}');

      assert.deepStrictEqual(stretch.bodies, [stageCallOf('SetPixelLines', session.setPixelLines)]);
      assert.deepStrictEqual(whole.bodies, [stageCallOf('SetPixelLines', everyLine)]);
      assert.deepStrictEqual(whole.printed, ['programmed the pixel lines', 'programmed the pixel lines', 'the stage leaves out flashes of this, to keep to its limit on flicker (get-state prints it)']);
    });
  });

  it.effect('set-pixel-lines fails with ProgrammerTargetUnnamed where its stretch holds the middle of no tube, sending nothing', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-pixel-lines', '--from', '10.6', '--to', '11.4'], 200, PLAYED_AS_ASKED);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ProgrammerTargetUnnamed.make({
          message: 'Name a stretch that holds a tube’s middle: the tubes are a metre long, their middles 0.5, 1.5 and on to 86.5 metres from the lines’ end over the stage, and --from <metres> and --to <metres> are its ends, both counted',
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });
});
