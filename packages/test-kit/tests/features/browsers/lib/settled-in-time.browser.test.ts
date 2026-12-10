import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { BROWSER_CASE_TIMEOUT, scopedBrowser } from '#src/features/browsers/lib/scoped-browser.ts';
import { waitedInTime } from '#src/features/browsers/lib/settled-in-time.ts';

/**
 * How long the browser case gives a missing element: short, so that the case shows the wait ends at it.
 */
const MISSING_ELEMENT_TIMEOUT = Duration.millis(500);

/**
 * How long the browser case may take from the wait's start to its failure: the element's timeout and some slack for a
 * loaded machine, far below the test timeout an uncapped wait would use up.
 */
const FAILS_FAST_WITHIN = Duration.seconds(5);

// The live clock, so that the cap of the page wait runs out; the file system, where the browser is looked up.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('waitedInTime in a browser', (it) => {
  it.effect(
    'fails fast, naming the page and the element, when an element never appears in a browser',
    () => {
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
    },
    BROWSER_CASE_TIMEOUT,
  );
});
