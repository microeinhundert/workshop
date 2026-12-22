import { scopedWidthContext } from '@microeinhundert/docs/testing';
import { scopedBrowser, scopedPage } from '@microeinhundert/test-kit/browsers';
import { Duration, Effect, String } from 'effect';
import { HttpServer } from 'effect/http';
import { SITE_BASE } from 'virtual:docs-site';

/**
 * How long a check of the demo may take: launching Chromium and loading the page once, a few seconds on a quiet machine
 * but more than Vitest's 5 s default on a busy one.
 */
export const DEMO_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * The landing page of the built site at a viewport width, once its script answers keys, which it does when nothing
 * loads any more, with no fade between two panels.
 */
export const landingPage = Effect.fnUntraced(function* (width: number) {
  const browser = yield* scopedBrowser;
  const context = yield* scopedWidthContext(browser, width);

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
