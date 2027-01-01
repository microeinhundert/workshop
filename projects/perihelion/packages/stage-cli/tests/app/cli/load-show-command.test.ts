import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';
import { flagRefused } from '#tests/helpers/stage-runs.ts';

/**
 * The first Track of the Show the cases load, with the pause after it, as the flag takes it.
 */
const FIRST = '{"track":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef","pauseSeconds":4}';

/**
 * The second, with its music and a Score.
 */
const SECOND = '{"track":"fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210","music":"00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff","score":"ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100"}';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Load show command', (it) => {
  it.effect('has the stage play the Show to the Tracks in the order of the flags, and says where to read that the list is taken', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['load-show', '--track', FIRST, '--track', SECOND], 200, {});

      const expected = yield* readJson(
        '{"Command": {"Tracks": [{"Track": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef", "PauseSeconds": {"PauseSeconds": 4}}, {"Track": "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210", "Music": {"Music": "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"}, "Score": {"Score": "ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100"}}]}}',
      );

      assert.deepStrictEqual(bodies, [stageCallOf('LoadShow', expected)]);
      assert.deepStrictEqual(printed, ['asked for a Show to Tracks: 2. get-state says when it is taken']);
    });
  });

  it.effect('refuses a Track with a pause longer than a Show, before it asks the stage anything', () => {
    return Effect.gen(function* () {
      const tooLong = '{"track":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef","pauseSeconds":5401}';
      const { bodies, result } = yield* againstStage(['load-show', '--track', tooLong], 200, {});

      assertFailure(
        result,
        flagRefused(['remote', 'load-show'], {
          expected: 'Expected 0 to 5400 for pauseSeconds',
          option: 'track',
          value: tooLong,
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });
});
