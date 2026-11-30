import { assert, describe, layer } from '@effect/vitest';
import { Array, Effect, Function } from 'effect';

import { callFailureFields, ExternalRefused } from '#src/shared/model/protocol-failures.ts';
import { FAKE_TRACKER } from '#tests/helpers/fake-tracker.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { runTracker } from '#tests/helpers/tracker-run.ts';

/**
 * A tracker that stores every link and order it is given.
 */
const STORING = {
  link: Function.constant(Effect.succeed({})),
  rank: Function.constant(Effect.succeed({})),
};

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Tracker command writes', (it) => {
  describe('link', () => {
    it.effect('a link the tracker stores exits 0 and names the direction, the first issue standing in the relation to the second', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(STORING, ['link', 'T-1', 'T-2', 'blocks']);

        assert.deepStrictEqual([run.exitCode, run.stdout], [0, ['linked: T-1 blocks T-2']]);
        assert.deepStrictEqual(run.calls, [
          {
            input: {
              from: 'T-1',
              to: 'T-2',
              type: 'blocks',
            },
            method: 'link',
          },
        ]);
      });
    });

    it.effect('a link the tracker refuses exits 1 with its reason', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            link: Function.constant(
              Effect.fail(
                ExternalRefused.make({
                  ...callFailureFields(FAKE_TRACKER, 'link', 'invalid: no link type "blocked-by"'),
                  kind: 'invalid',
                }),
              ),
            ),
          },
          ['link', 'T-1', 'T-2', 'blocked-by'],
        );

        assert.deepStrictEqual([run.exitCode, run.stderr], [1, ['\nERROR\n  fake-tracker link: invalid: no link type "blocked-by"\nNothing was linked: check both keys and the link type.']]);
      });
    });

    it.effect('a missing type or an empty key exits 2 with usage, asking the tracker nothing', () => {
      return Effect.gen(function* () {
        const missingType = yield* runTracker(STORING, ['link', 'T-1', 'T-2']);
        const emptyKey = yield* runTracker(STORING, ['link', '', 'T-2', 'blocks']);

        assert.deepStrictEqual([missingType.exitCode, emptyKey.exitCode, missingType.calls, emptyKey.calls], [2, 2, [], []]);
        assert.include(Array.join(missingType.stderr, '\n'), 'Missing required argument: type');
      });
    });
  });

  describe('rank', () => {
    it.effect('an order the tracker stores exits 0, the keys after the anchor in their order', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(STORING, ['rank', 'T-1', 'T-3', 'T-2']);

        assert.deepStrictEqual([run.exitCode, run.stdout], [0, ['ranked after T-1: T-3 T-2']]);
        assert.deepStrictEqual(run.calls, [
          {
            input: {
              after: 'T-1',
              keys: ['T-3', 'T-2'],
            },
            method: 'rank',
          },
        ]);
      });
    });

    it.effect('an order the tracker refuses in part exits 1 with the issue that failed', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(
          {
            rank: Function.constant(
              Effect.fail(
                ExternalRefused.make({
                  ...callFailureFields(FAKE_TRACKER, 'rank', 'invalid: T-3: the issue is not on the board'),
                  kind: 'invalid',
                }),
              ),
            ),
          },
          ['rank', 'T-1', 'T-3', 'T-2'],
        );

        assert.deepStrictEqual([run.exitCode, run.stderr], [1, ['\nERROR\n  fake-tracker rank: invalid: T-3: the issue is not on the board\nShow the board before ranking again: issues before the one that failed may have moved.']]);
      });
    });

    it.effect('one key exits 2 with usage, asking the tracker nothing', () => {
      return Effect.gen(function* () {
        const run = yield* runTracker(STORING, ['rank', 'T-1']);

        assert.deepStrictEqual([run.exitCode, run.calls], [2, []]);
        assert.include(Array.join(run.stderr, '\n'), 'Missing required argument: keys');
      });
    });
  });
});
