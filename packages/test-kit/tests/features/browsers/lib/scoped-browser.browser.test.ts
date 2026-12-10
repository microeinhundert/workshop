import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { BROWSER_CASE_TIMEOUT, scopedBrowser, scopedContext, scopedPage } from '#src/features/browsers/lib/scoped-browser.ts';

/**
 * A page that needs no server: its title, and a heading the page can be asked for.
 */
const PAGE_URL = 'data:text/html,<title>Scoped</title><h1>Hello</h1>';

// The live clock, so that the caps of the page waits run out; the file system, where the browser is looked up.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The scoped browser helpers', (it) => {
  it.effect(
    'give a page of a context with the given options once the page has loaded',
    () => {
      return Effect.gen(function* () {
        const browser = yield* scopedBrowser;

        const context = yield* scopedContext(browser, {
          colorScheme: 'dark',
        });

        const page = yield* scopedPage(context, PAGE_URL);

        const [title, dark] = yield* Effect.promise(() => {
          return Promise.all([
            page.title(),
            page.evaluate(() => {
              return matchMedia('(prefers-color-scheme: dark)').matches;
            }),
          ]);
        });

        assert.strictEqual(title, 'Scoped');
        assert.isTrue(dark);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'close the browser with its scope',
    () => {
      return Effect.gen(function* () {
        const browser = yield* Effect.scoped(scopedBrowser);

        assert.isFalse(browser.isConnected());
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
