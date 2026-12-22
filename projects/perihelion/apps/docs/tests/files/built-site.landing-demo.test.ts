import { assert, layer } from '@effect/vitest';
import { builtSiteLayer, DESKTOP_WIDTH, scopedWidthContext } from '@microeinhundert/docs/testing';
import { scopedBrowser, scopedPage } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { Page } from 'playwright';
import { SITE_BASE } from 'virtual:docs-site';

/**
 * How long a check of the demo may take: launching Chromium and loading the page once, a few seconds on a quiet machine
 * but more than Vitest's 5 s default on a busy one.
 */
const DEMO_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * A key and the tab it is to select.
 */
interface Press {
  readonly key: string;
  readonly tab: string;
}

/**
 * Keys pressed one after the other from the first tab on, each with the tab it selects: the arrows go round the list,
 * and Home and End to its ends.
 */
const PRESSES: readonly Press[] = [
  {
    key: 'ArrowRight',
    tab: 'Shape one beam',
  },
  {
    key: 'End',
    tab: 'Move the camera',
  },
  {
    key: 'ArrowRight',
    tab: 'Draw with a laser',
  },
  {
    key: 'ArrowLeft',
    tab: 'Move the camera',
  },
  {
    key: 'Home',
    tab: 'Draw with a laser',
  },
];

/**
 * The tab of a title, once it is selected; its wait fails where the key selected another.
 */
const selectedTab = (page: Page, title: string) => {
  return page.getByRole('tab', {
    name: title,
    selected: true,
  });
};

/**
 * Presses a key and says what the demo shows once its tab is selected: whether the tab has the focus, how many panels
 * are to be seen, and whether the one that is names the tab as its label.
 */
const demoAfter = Effect.fnUntraced(function* (page: Page, { key, tab }: Press) {
  yield* Effect.promise(() => {
    return page.keyboard.press(key);
  });

  yield* Effect.promise(() => {
    return selectedTab(page, tab).waitFor();
  });

  const focused = yield* Effect.promise(() => {
    return page.locator(':focus').textContent();
  });

  const panels = yield* Effect.promise(() => {
    return page.getByRole('tabpanel').count();
  });

  const labelled = yield* Effect.promise(() => {
    return page
      .getByRole('tabpanel', {
        name: tab,
      })
      .count();
  });

  return {
    focused,
    labelled,
    panels,
  };
});

/**
 * The landing page of the built site, once its script answers keys, which it does when nothing loads any more, with no
 * fade between two panels.
 */
const landingPage = Effect.gen(function* () {
  const browser = yield* scopedBrowser;
  const context = yield* scopedWidthContext(browser, DESKTOP_WIDTH);

  const url = yield* HttpServer.addressFormattedWith((origin) => {
    return Effect.succeed(String.concat(origin, SITE_BASE));
  });

  const page = yield* scopedPage(context, url);

  yield* Effect.promise(() => {
    return page.emulateMedia({
      reducedMotion: 'reduce',
    });
  });

  yield* Effect.promise(() => {
    return page.waitForLoadState('networkidle');
  });

  return page;
});

// The live clock, so that the page's own timeouts run.
layer(builtSiteLayer, {
  excludeTestServices: true,
})('The demo on the built landing page', (it) => {
  it.effect(
    'is a tab list: a key selects a tab, which takes the focus and shows its own panel alone',
    () => {
      return Effect.gen(function* () {
        const page = yield* landingPage;

        yield* Effect.promise(() => {
          return page.getByRole('tab').first().focus();
        });

        const shown = yield* Effect.forEach(
          PRESSES,
          (press) => {
            return demoAfter(page, press);
          },
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(
          shown,
          Array.map(PRESSES, ({ tab }) => {
            return {
              focused: tab,
              labelled: 1,
              panels: 1,
            };
          }),
        );
      });
    },
    DEMO_TIMEOUT,
  );

  it.effect(
    'is one stop of the tab key: it leaves the list for the panel of the selected tab',
    () => {
      return Effect.gen(function* () {
        const page = yield* landingPage;

        yield* Effect.promise(() => {
          return page.getByRole('tab').first().focus();
        });

        yield* Effect.promise(() => {
          return page.keyboard.press('Tab');
        });

        const focused = yield* Effect.promise(() => {
          return page.locator('[role=tabpanel] :focus').count();
        });

        assert.strictEqual(focused, 1);
      });
    },
    DEMO_TIMEOUT,
  );
});
