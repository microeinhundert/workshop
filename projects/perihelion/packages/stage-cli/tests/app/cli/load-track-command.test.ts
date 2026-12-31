import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';
import { flagRefused } from '#tests/helpers/stage-runs.ts';

/**
 * The ID of the Track the cases load.
 */
const TRACK = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

/**
 * The ID of that Track's music.
 */
const MUSIC = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210';

/**
 * The ID of a Score for it.
 */
const SCORE = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Load track command', (it) => {
  it.effect('has the stage fetch a Track by its ID, and says where to read that it is loaded', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['load-track', '--track', TRACK], 200, {});
      const expected = yield* readJson('{"Command": {"Track": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}}');

      assert.deepStrictEqual(bodies, [stageCallOf('LoadTrack', expected)]);
      assert.deepStrictEqual(printed, [`asked for the Track ${TRACK}: get-state says when it is loaded`]);
    });
  });

  it.effect('names the Track’s music beside it', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['load-track', '--track', TRACK, '--music', MUSIC], 200, {});

      const expected = yield* readJson('{"Command": {"Track": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "Music": {"Music": "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"}}}');

      assert.deepStrictEqual(bodies, [stageCallOf('LoadTrack', expected)]);
    });
  });

  it.effect('names the Score to play over it', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['load-track', '--track', TRACK, '--music', MUSIC, '--score', SCORE], 200, {});

      const expected = yield* readJson(
        '{"Command": {"Track": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "Music": {"Music": "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210"}, "Score": {"Score": "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"}}}',
      );

      assert.deepStrictEqual(bodies, [stageCallOf('LoadTrack', expected)]);
    });
  });

  it.effect('refuses a path in place of an ID, before it asks the stage anything', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['load-track', '--track', '/Users/ada/sound.wav'], 200, {});

      assertFailure(
        result,
        flagRefused(['remote', 'load-track'], {
          expected: 'Expected 64 digits, 0 to 9 and a to f',
          option: 'track',
          value: '/Users/ada/sound.wav',
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });
});
