import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBrowser } from '@microeinhundert/test-kit/features/browsers/lib/scoped-browser.ts';
import { Duration, Effect, String } from 'effect';

import { hydrated } from '#tests/helpers/hydrated.ts';

/**
 * How long a page that never hydrates is waited for: short, so that the case shows the wait ends.
 */
const NEVER_HYDRATED_TIMEOUT = Duration.millis(500);

/**
 * How long a page that hydrates later is waited for.
 */
const LATER_TIMEOUT = Duration.seconds(5);

/**
 * A server-rendered page whose button React has not hydrated.
 */
const SERVER_RENDERED = '<main><button type="button">Copy Markdown</button></main>';

/**
 * Marks the button as React marks a DOM node it hydrated, with its props under a `__reactProps$` key, after a moment.
 */
const HYDRATE_BUTTON_LATER = '<script>setTimeout(() => { document.querySelector("button")["__reactProps$test"] = {}; }, 300);</script>';

/**
 * A blank page of a new browser, for the scope.
 */
const scopedBlankPage = Effect.gen(function* () {
  const browser = yield* scopedBrowser;

  return yield* Effect.acquireRelease(
    Effect.promise(() => {
      return browser.newPage();
    }),
    (opened) => {
      return Effect.promise(() => {
        return opened.close();
      });
    },
  );
});

// The file system, where the browser is looked up.
layer(NodeServices.layer)('hydrated in a browser', (it) => {
  it.effect(
    'fails, naming the page and what it waited for, when React never hydrates the page',
    () => {
      return Effect.gen(function* () {
        const page = yield* scopedBlankPage;

        yield* Effect.promise(() => {
          return page.setContent(SERVER_RENDERED);
        });

        const timedOut = yield* hydrated(page, 'http://localhost/docs', {
          timeout: NEVER_HYDRATED_TIMEOUT,
        }).pipe(Effect.flip);

        assert.strictEqual(timedOut.message, 'http://localhost/docs: gave up waiting for the page to be hydrated by React after 500ms');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'waits until React has put its props on a DOM node of the page',
    () => {
      return Effect.gen(function* () {
        const page = yield* scopedBlankPage;

        yield* Effect.promise(() => {
          return page.setContent(String.concat(SERVER_RENDERED, HYDRATE_BUTTON_LATER));
        });

        yield* hydrated(page, 'http://localhost/docs', {
          timeout: LATER_TIMEOUT,
        });
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
