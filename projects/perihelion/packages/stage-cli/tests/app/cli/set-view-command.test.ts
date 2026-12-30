import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';
import { CliError } from 'effect/cli';

import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Set view command', (it) => {
  it.effect('calls the stage actor over HTTP with the command of the documented session', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const { bodies, printed, urls } = yield* againstStage(['set-view', '--view', 'crane', '--zoom', '1.5'], 200, {});

      assert.deepStrictEqual(urls, ['http://127.0.0.1:30010/remote/object/call']);
      assert.deepStrictEqual(bodies, [stageCallOf('SetView', session.setView)]);
      assert.deepStrictEqual(printed, ['showing crane']);
    });
  });

  it.effect('takes its turn and tilt in degrees and refuses a tilt past 70', () => {
    return Effect.gen(function* () {
      const turned = yield* againstStage(['set-view', '--view', 'hall', '--yaw', '-30', '--pitch', '12.5'], 200, {});
      const refused = yield* againstStage(['set-view', '--view', 'hall', '--pitch', '80'], 200, {});

      assert.deepStrictEqual(turned.bodies, [
        stageCallOf('SetView', {
          Command: {
            Pitch: 12.5,
            View: 'Hall',
            Yaw: -30,
            Zoom: 1,
          },
        }),
      ]);
      assertFailure(
        refused.result,
        CliError.ShowHelp.make({
          commandPath: ['remote', 'set-view'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected -75 to 70',
              kind: 'flag',
              option: 'pitch',
              value: '80',
            }),
          ],
        }),
      );
      assert.deepStrictEqual(refused.bodies, []);
    });
  });
});
