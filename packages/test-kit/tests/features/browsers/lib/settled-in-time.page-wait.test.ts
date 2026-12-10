import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Exit } from 'effect';
import { errors } from 'playwright';

import { waitedInTime } from '#src/features/browsers/lib/settled-in-time.ts';

describe('waitedInTime', () => {
  it.effect('hands the wait its timeout in milliseconds, and succeeds when it settles', () => {
    return Effect.gen(function* () {
      const exit = yield* waitedInTime({
        awaited: 'the "Copy Markdown" button',
        page: 'http://localhost/docs',
        timeout: Duration.seconds(3),
        wait: (timeout) => {
          // Settles only when handed 3000 ms, and gives up as Playwright does otherwise.
          if (timeout !== 3000) {
            return Promise.reject(new errors.TimeoutError(`Timeout ${timeout}ms exceeded.`));
          }

          return Promise.resolve();
        },
      }).pipe(Effect.exit);

      assert.isTrue(Exit.isSuccess(exit));
    });
  });

  it.effect('fails naming the page, what it waited for and how long when Playwright gives up', () => {
    return Effect.gen(function* () {
      const timedOut = yield* waitedInTime({
        awaited: 'the "Copy Markdown" button',
        page: 'http://localhost/docs',
        timeout: Duration.seconds(3),
        wait: () => {
          return Promise.reject(new errors.TimeoutError('Timeout 3000ms exceeded.'));
        },
      }).pipe(Effect.flip);

      assert.strictEqual(timedOut._tag, 'WaitTimedOut');
      assert.strictEqual(timedOut.message, 'http://localhost/docs: gave up waiting for the "Copy Markdown" button after 3s');
    });
  });
});
