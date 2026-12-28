import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBrowser, scopedPage, waitedInTime } from '@microeinhundert/test-kit/browsers';
import { Duration, Effect, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { Page } from 'playwright';
import { SITE_BASE } from 'virtual:docs-site';

import { hydrated } from '#tests/helpers/hydrated.ts';
import { DESKTOP_WIDTH, scopedWidthContext } from '#tests/helpers/phone-browser.ts';
import { builtSiteLayer } from '#tests/helpers/served-site.ts';

/**
 * How long the search may take to open, to answer what is typed, the download of its index included, or to lead to the
 * page of a result.
 */
const SEARCH_TIMEOUT = Duration.seconds(5);

/**
 * A search of the docs as a reader makes it: the words typed, the text of a result it must find, and the address of
 * that result below the sub-site's base path.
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
 * Registers the suite that opens the search of the built sub-site by its shortcut, types some words and follows a
 * result: the browser searches the index the build exported, with no server behind it.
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

          const context = yield* Effect.flatMap(scopedBrowser, (browser) => {
            return scopedWidthContext(browser, DESKTOP_WIDTH);
          });

          const page = yield* scopedPage(context, String.concat(base, 'docs'));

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
  });
};
