import { thrownText } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, type Page } from 'playwright';

import { BrowserLaunchFailed } from '#src/features/browsers/lib/browser-failures.ts';
import { executableOptions, installedChromium } from '#src/features/browsers/lib/installed-chromium.ts';
import { waitedInTime } from '#src/features/browsers/lib/settled-in-time.ts';

/**
 * How long Chromium may take to start.
 */
const LAUNCH_TIMEOUT = Duration.seconds(30);

/**
 * How long Chromium may take to exit once a scope closes it, on a loaded machine. `browser.close()` has no timeout of
 * its own and waits for the process to exit, which took about 10 s under a full `turbo run test` (#1435).
 */
const CLOSE_ALLOWANCE = Duration.seconds(20);

/**
 * How long the waits on a page of a case under `BROWSER_CASE_TIMEOUT` may take together: each has a timeout of its own
 * of a few seconds at most.
 */
const CASE_WAITS_ALLOWANCE = Duration.seconds(10);

/**
 * How long a case that starts its own browser with `scopedBrowser` and only waits on a page with short timeouts of its
 * own may take, in milliseconds, as Vitest's case timeout: Chromium's launch and its exit, each at its limit, and the
 * case's own waits. Vitest's default of 5 s counts the launch and the exit too, which under load take longer than the
 * whole case does alone (#1435); a case that hangs still fails at this limit.
 */
export const BROWSER_CASE_TIMEOUT = Duration.toMillis(Duration.sum(Duration.sum(LAUNCH_TIMEOUT, CLOSE_ALLOWANCE), CASE_WAITS_ALLOWANCE));

/**
 * How long a page may take to load until its network is idle, on a loaded machine.
 */
const PAGE_LOAD_TIMEOUT = Duration.seconds(15);

/**
 * How long any other wait of a page in a context may take when its caller gives it no timeout of its own, such as a
 * click waiting for its element: Playwright's own default is 30 s.
 */
const PAGE_WAIT_TIMEOUT = Duration.seconds(5);

/**
 * Playwright's Chromium for the scope, closed when it ends: Playwright's own launch, or the build `installedChromium`
 * finds installed where the one the pinned Playwright wants is missing.
 */
export const scopedBrowser = Effect.acquireRelease(
  Effect.flatMap(installedChromium(chromium.executablePath()), (executable) => {
    return Effect.tryPromise({
      catch: (cause) => {
        return BrowserLaunchFailed.make({
          cause,
          message: `Chromium could not be launched (timeout ${Duration.format(LAUNCH_TIMEOUT)}): ${thrownText(cause)}`,
        });
      },
      try: () => {
        return chromium.launch({
          ...executableOptions(executable),
          timeout: Duration.toMillis(LAUNCH_TIMEOUT),
        });
      },
    });
  }),
  (browser) => {
    return Effect.promise(() => {
      return browser.close();
    });
  },
);

/**
 * A browser context with the given options for the scope, whose pages' waits give up after `PAGE_WAIT_TIMEOUT` unless
 * their caller gives them a timeout of their own.
 */
export const scopedContext = (browser: Browser, options: BrowserContextOptions) => {
  return Effect.acquireRelease(
    Effect.promise(() => {
      return browser.newContext(options);
    }),
    (context) => {
      return Effect.promise(() => {
        return context.close();
      });
    },
  ).pipe(
    Effect.tap((context) => {
      return Effect.sync(() => {
        context.setDefaultTimeout(Duration.toMillis(PAGE_WAIT_TIMEOUT));
      });
    }),
  );
};

/**
 * A page for the scope, closed when it ends.
 */
const scopedOpenedPage = (open: () => Promise<Page>) => {
  return Effect.acquireRelease(Effect.promise(open), (page) => {
    return Effect.promise(() => {
      return page.close();
    });
  });
};

/**
 * A blank page of the browser for the scope, in a context of its own, for a case that sets the page's content itself.
 */
export const scopedBlankPage = (browser: Browser) => {
  return scopedOpenedPage(() => {
    return browser.newPage();
  });
};

/**
 * A page of the context showing the URL once its network is idle, for the scope; fails naming the page when it does
 * not load within `PAGE_LOAD_TIMEOUT`.
 */
export const scopedPage = (context: BrowserContext, url: string) => {
  return scopedOpenedPage(() => {
    return context.newPage();
  }).pipe(
    Effect.tap((page) => {
      return waitedInTime({
        awaited: 'the page to load and its network to go idle',
        page: url,
        timeout: PAGE_LOAD_TIMEOUT,
        wait: (timeout) => {
          return page.goto(url, {
            timeout,
            waitUntil: 'networkidle',
          });
        },
      });
    }),
  );
};
