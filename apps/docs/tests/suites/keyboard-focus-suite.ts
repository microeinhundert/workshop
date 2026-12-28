import { assert, layer } from '@effect/vitest';
import { scopedBrowser, scopedContext, scopedPage } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, Order, pipe, Predicate, Stream, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { Page } from 'playwright';
import { SITE_BASE } from 'virtual:docs-site';

import { COLOR_SCHEMES } from '#tests/helpers/accessibility.ts';
import { ringProblems } from '#tests/helpers/focus-ring.ts';
import { hydrated } from '#tests/helpers/hydrated.ts';
import { measureFocus } from '#tests/helpers/in-page-focus.ts';
import { DESKTOP_WIDTH, measured } from '#tests/helpers/phone-browser.ts';
import { builtSiteLayer } from '#tests/helpers/served-site.ts';

/**
 * How long going through one page with the tab key may take: some 80 stops, a few seconds on a quiet machine.
 */
const FOCUS_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * The most stops a page is gone through for, so that a page the focus never leaves ends the walk.
 */
const MOST_STOPS = 300;

/**
 * The stop the next press of the tab key leads to, none once the focus has left the page.
 */
const nextStop = Effect.fnUntraced(function* (page: Page, url: string) {
  yield* Effect.promise(() => {
    return page.keyboard.press('Tab');
  });

  return yield* measured({
    awaited: 'the ring of the element with the focus',
    measure: measureFocus,
    page,
    url,
  });
});

/**
 * Every stop of the tab key on a page, from its start until the focus leaves it.
 */
const focusedStops = (page: Page, url: string) => {
  return Stream.fromEffectRepeat(nextStop(page, url)).pipe(Stream.takeWhile(Predicate.isNotNull), Stream.take(MOST_STOPS), Stream.runCollect);
};

/**
 * Registers the suite that goes through the landing page and the given docs page with the tab key, in the light and the
 * dark theme, and fails on a stop the site's one focus style does not mark. The docs page is one that shows what the
 * project's pages have: code, tabs, links.
 */
export const keyboardFocusSuite = (docsPath: string) => {
  // The live clock, so that the caps of the page waits (`withinTime`) run out.
  layer(builtSiteLayer, {
    excludeTestServices: true,
  })('The built site under the tab key', (it) => {
    it.effect.each(
      Array.cartesianWith(['', docsPath], COLOR_SCHEMES, (path, scheme) => {
        return {
          path,
          scheme,
        };
      }),
    )(
      'marks every stop of /$path in the $scheme theme with the one focus style',
      ({ path, scheme }) => {
        return Effect.gen(function* () {
          const browser = yield* scopedBrowser;

          const context = yield* scopedContext(browser, {
            colorScheme: scheme,
            viewport: {
              height: 800,
              width: DESKTOP_WIDTH,
            },
          });

          const url = yield* HttpServer.addressFormattedWith((origin) => {
            return Effect.succeed(pipe(origin, String.concat(SITE_BASE), String.concat(path)));
          });

          const page = yield* scopedPage(context, url);

          yield* hydrated(page, url);

          const stops = yield* focusedStops(page, url);

          const problems = Array.flatMap(stops, (stop) => {
            return Array.map(ringProblems(stop), (problem) => {
              return `${stop.description}: ${problem}`;
            });
          });

          assert.isAtLeast(stops.length, 10);
          assert.isBelow(stops.length, MOST_STOPS);
          assert.deepStrictEqual(pipe(problems, Array.dedupe, Array.sort(Order.String)), []);
        });
      },
      FOCUS_TIMEOUT,
    );
  });
};
