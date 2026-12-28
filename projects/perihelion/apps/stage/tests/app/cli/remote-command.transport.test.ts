import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';
import { flagRefused } from '#tests/helpers/stage-runs.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Remote command, the transport', (it) => {
  it.effect('set-transport holds the transport and plays it on where it stands, naming no moment and no rate', () => {
    return Effect.gen(function* () {
      const held = yield* againstStage(['set-transport'], 200, {});
      const playing = yield* againstStage(['set-transport', '--playing'], 200, {});

      assert.deepStrictEqual(
        [...held.bodies, ...playing.bodies],
        Array.map([false, true], (bIsPlaying) => {
          return stageCallOf('SetTransport', {
            Command: {
              bIsPlaying,
            },
          });
        }),
      );
      assert.deepStrictEqual(playing.printed, ['held where it stands', 'playing on from where it stood']);
    });
  });

  it.effect('set-transport moves to any moment, the stage wrapping it into the Score, at a rate up to 8', () => {
    return Effect.gen(function* () {
      const moved = yield* againstStage(['set-transport', '--time', '95', '--rate', '8', '--playing'], 200, {});
      const tooFast = yield* againstStage(['set-transport', '--time', '0', '--rate', '9'], 200, {});

      assert.deepStrictEqual(moved.bodies, [
        stageCallOf('SetTransport', {
          Command: {
            bIsPlaying: true,
            Rate: {
              Rate: 8,
            },
            Seconds: {
              Seconds: 95,
            },
          },
        }),
      ]);
      assertFailure(
        tooFast.result,
        flagRefused(['remote', 'set-transport'], {
          expected: 'Expected 0 to 8',
          option: 'rate',
          value: '9',
        }),
      );
      assert.deepStrictEqual(tooFast.bodies, []);
    });
  });
});
