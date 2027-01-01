import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';
import { flagRefused } from '#tests/helpers/stage-runs.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Set transport command', (it) => {
  it.effect('moves to a moment at a rate with the command of the documented session', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const { bodies, printed } = yield* againstStage(['set-transport', '--time', '16.25', '--rate', '1'], 200, {});

      assert.deepStrictEqual(bodies, [stageCallOf('SetTransport', session.setTransport)]);
      assert.deepStrictEqual(printed, ['moved to 16.25 s']);
    });
  });

  it.effect('holds the transport and plays it on where it stands, naming no moment and no rate', () => {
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
      assert.deepStrictEqual(playing.printed, ['held where it stands', 'playing on']);
    });
  });

  it.effect('jumps to a Track of the Show, at its start or at a moment of it', () => {
    return Effect.gen(function* () {
      const start = yield* againstStage(['set-transport', '--track-index', '2'], 200, {});
      const moment = yield* againstStage(['set-transport', '--track-index', '0', '--time', '16.25'], 200, {});

      assert.deepStrictEqual(
        [...start.bodies, ...moment.bodies],
        [
          stageCallOf('SetTransport', {
            Command: {
              bIsPlaying: false,
              TrackIndex: {
                TrackIndex: 2,
              },
            },
          }),
          stageCallOf('SetTransport', {
            Command: {
              bIsPlaying: false,
              Seconds: {
                Seconds: 16.25,
              },
              TrackIndex: {
                TrackIndex: 0,
              },
            },
          }),
        ],
      );
      assert.deepStrictEqual(moment.printed, ['asked for 0 s of the Track at 2: get-state says when it is there', 'asked for 16.25 s of the Track at 0: get-state says when it is there']);
    });
  });

  it.effect('moves to any moment, the stage wrapping it into the Score, at a rate up to 8', () => {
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
