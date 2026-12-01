import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Exit } from 'effect';
import { errors } from 'playwright';

import { scopedBrowser } from '#tests/helpers/accessibility.ts';
import { waitedInTime } from '#tests/helpers/settled-in-time.ts';

/**
 * How long the browser case gives a missing element: short, so that the case shows the wait ends at it.
 */
const MISSING_ELEMENT_TIMEOUT = Duration.millis(500);

/**
 * How long the browser case may take from the wait's start to its failure: the element's timeout and some slack for a
 * loaded machine, far below the test timeout an uncapped wait would use up.
 */
const FAILS_FAST_WITHIN = Duration.seconds(5);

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

  it.live('fails fast, naming the page and the element, when an element never appears in a browser', () => {
    return Effect.gen(function* () {
      const browser = yield* scopedBrowser;

      const page = yield* Effect.acquireRelease(
        Effect.promise(() => {
          return browser.newPage();
        }),
        (opened) => {
          return Effect.promise(() => {
            return opened.close();
          });
        },
      );

      yield* Effect.promise(() => {
        return page.setContent('<main><p>No button here.</p></main>');
      });

      const [elapsed, timedOut] = yield* waitedInTime({
        awaited: 'the "Copy Markdown" button',
        page: page.url(),
        timeout: MISSING_ELEMENT_TIMEOUT,
        wait: (timeout) => {
          return page
            .getByRole('button', {
              exact: true,
              name: 'Copy Markdown',
            })
            .waitFor({
              timeout,
            });
        },
      }).pipe(Effect.flip, Effect.timed);

      assert.strictEqual(timedOut.message, 'about:blank: gave up waiting for the "Copy Markdown" button after 500ms');
      assert.isTrue(Duration.isLessThan(elapsed, FAILS_FAST_WITHIN), Duration.format(elapsed));
    });
  });
});
