import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBrowser, scopedPage, waitedInTime } from '@microeinhundert/test-kit/browsers';
import { Duration, Effect, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { Page } from 'playwright';
import { SITE_BASE } from 'virtual:docs-site';

import { hydrated } from '#tests/helpers/hydrated.ts';
import { measureResultsDrift } from '#tests/helpers/in-page-search-results.ts';
import { DESKTOP_WIDTH, measured, scopedWidthContext } from '#tests/helpers/phone-browser.ts';
import { builtSiteLayer } from '#tests/helpers/served-site.ts';

/**
 * How long the search may take to open, to answer what is typed, the
 * download of its index included, or to lead to the page of a result.
 */
const SEARCH_TIMEOUT = Duration.seconds(5);

/**
 * A search of the docs as a reader makes it: the words typed, the text of a result
 * it must find, and the address of that result below the sub-site's base path.
 */
interface DocsSearch {
  readonly leadsTo: string;
  readonly result: string;
  readonly words: string;
}

/**
 * What holds in the page once the search has answered its shortcut, which the check itself sends as an event of its own
 * and not as a press of the keyboard. The page listens for
 * the shortcut only some time after React hydrated its first node, so one press after that can be lost, and a second
 * one would close a search the first had opened. The listener cancels the event it answers, so the check, repeated
 * until it holds, opens the search exactly once.
 */
const SHORTCUT_ANSWERED = "!window.dispatchEvent(new KeyboardEvent('keydown', { cancelable: true, ctrlKey: true, key: 'k' }))";

/**
 * A page of the docs at a laptop's width for the scope, in a browser of its own.
 */
const scopedDocsPage = Effect.fnUntraced(function* (base: string) {
  const browser = yield* scopedBrowser;
  const context = yield* scopedWidthContext(browser, DESKTOP_WIDTH);

  return yield* scopedPage(context, String.concat(base, 'docs'));
});

/**
 * Opens the search of a page by its shortcut and types the words into the field once it has the focus.
 */
const searchFor = Effect.fnUntraced(function* (page: Page, words: string) {
  yield* hydrated(page, page.url(), {
    awaited: 'the search to answer its shortcut',
    ready: SHORTCUT_ANSWERED,
  });

  yield* waitedInTime({
    awaited: 'the field of the search to take the focus',
    page: page.url(),
    timeout: SEARCH_TIMEOUT,
    wait: (timeout) => {
      return page.locator('[role=combobox]:focus').waitFor({
        timeout,
      });
    },
  });

  yield* Effect.promise(() => {
    return page.keyboard.type(words);
  });
});

/**
 * Follows the first result with the text.
 */
const followResult = (page: Page, result: string) => {
  return waitedInTime({
    awaited: `the result "${result}"`,
    page: page.url(),
    timeout: SEARCH_TIMEOUT,
    wait: (timeout) => {
      return page
        .getByRole('option', {
          name: result,
        })
        .first()
        .click({
          timeout,
        });
    },
  });
};

/**
 * Registers the suite that opens the search of the built sub-site by its shortcut,
 * types some words and follows a result, which keeps its place while the list opens:
 * the browser searches the index the build exported, with no server behind it.
 */
export const searchSuite = ({ leadsTo, result, words }: DocsSearch) => {
  // The live clock, so that the caps of the page waits run out.
  layer(builtSiteLayer, {
    excludeTestServices: true,
  })('The search of the built site', (it) => {
    it.effect(
      `finds "${result}" for "${words}" and leads to its page`,
      () => {
        return Effect.gen(function* () {
          const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);
          const base = String.concat(origin, SITE_BASE);
          const expected = String.concat(base, leadsTo);

          const page = yield* scopedDocsPage(base);

          yield* searchFor(page, words);
          yield* followResult(page, result);

          yield* waitedInTime({
            awaited: `the address of the result, ${expected}`,
            page: page.url(),
            timeout: SEARCH_TIMEOUT,
            wait: (timeout) => {
              return page.waitForURL(expected, {
                timeout,
              });
            },
          });

          assert.strictEqual(page.url(), expected);
        });
      },
      BROWSER_CASE_TIMEOUT,
    );

    // A box that scrolls while it grows springs back at its full height: a press begun
    // on one result then ends on the next, and leads nowhere or to the wrong page.
    it.effect(
      'keeps the results in their place while their box grows and one is scrolled into view',
      () => {
        return Effect.gen(function* () {
          const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);
          const page = yield* scopedDocsPage(String.concat(origin, SITE_BASE));

          yield* searchFor(page, words);

          yield* waitedInTime({
            awaited: `the results for "${words}"`,
            page: page.url(),
            timeout: SEARCH_TIMEOUT,
            wait: (timeout) => {
              return page.getByRole('option').first().waitFor({
                timeout,
              });
            },
          });

          const drift = yield* measured({
            awaited: 'how far the box of the results scrolls',
            measure: measureResultsDrift,
            page,
            url: page.url(),
          });

          assert.strictEqual(drift, 0);
        });
      },
      BROWSER_CASE_TIMEOUT,
    );
  });
};
