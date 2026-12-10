import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { withinTime } from '#src/features/browsers/lib/settled-in-time.ts';

/**
 * How long the cases give a wait: short, so that the hung case shows the wait ends at it.
 */
const WAIT_TIMEOUT = Duration.millis(500);

/**
 * How long the hung case may take from the wait's start to its failure: the wait's timeout and some slack for a loaded
 * machine, far below the test timeout an uncapped wait would use up.
 */
const FAILS_FAST_WITHIN = Duration.seconds(5);

describe('withinTime', () => {
  it.live('fails fast, naming the page and what it waited for, when a wait with no timeout of its own never settles', () => {
    return Effect.gen(function* () {
      // `Effect.never` stands in for axe's check of a page that hangs.
      const [elapsed, timedOut] = yield* Effect.never.pipe(
        withinTime({
          awaited: "axe's check",
          page: 'http://localhost/docs',
          timeout: WAIT_TIMEOUT,
        }),
        Effect.flip,
        Effect.timed,
      );

      assert.strictEqual(timedOut._tag, 'WaitTimedOut');
      assert.strictEqual(timedOut.message, "http://localhost/docs: gave up waiting for axe's check after 500ms");
      assert.isTrue(Duration.isLessThan(elapsed, FAILS_FAST_WITHIN), Duration.format(elapsed));
    });
  });

  it.effect('passes on what the wait answered when it settles in time', () => {
    return Effect.gen(function* () {
      const answered = yield* Effect.succeed('checked').pipe(
        withinTime({
          awaited: "axe's check",
          page: 'http://localhost/docs',
          timeout: WAIT_TIMEOUT,
        }),
      );

      assert.strictEqual(answered, 'checked');
    });
  });
});
