import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

import { recentlySeen, rememberSeen } from '#src/features/pull-request/lib/seen-pull-requests.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { stopIn } from '#tests/helpers/stop-check-world.ts';

/**
 * The branch every case asks about.
 */
const TOUCH = {
  branch: 'feature',
  root: '/work/site',
};

/**
 * The stop every case asks at.
 */
const STOP = stopIn(TOUCH.root, false);

/**
 * How many minutes a branch counts as seen.
 */
const MINUTES = 10;

layer(SESSION_STATE_LAYER)('The branches seen with a pull request', (it) => {
  it.effect('are remembered for the given minutes', () => {
    return Effect.gen(function* () {
      const before = yield* recentlySeen(STOP, TOUCH, MINUTES);

      yield* rememberSeen(STOP, TOUCH);

      const after = yield* recentlySeen(STOP, TOUCH, MINUTES);

      yield* TestClock.adjust(Duration.minutes(MINUTES));

      const later = yield* recentlySeen(STOP, TOUCH, MINUTES);

      assert.deepStrictEqual([before, after, later], [false, true, false]);
    }).pipe(withEnvironment({}));
  });

  it.effect.each([
    {
      seen: '0x1',
    },
    {
      seen: '1e300',
    },
    {
      seen: '1.',
    },
  ])('are asked about again where the time of the last look reads "$seen", which no look writes', ({ seen }) => {
    return Effect.gen(function* () {
      const sessionState = yield* SessionState;
      const entry = yield* sessionState.keyed('pr-seen', `${TOUCH.root}\n${TOUCH.branch}`);

      yield* sessionState.write(STOP, entry, seen);

      const isSeen = yield* recentlySeen(STOP, TOUCH, MINUTES);

      assert.isFalse(isSeen);
    }).pipe(withEnvironment({}));
  });
});
