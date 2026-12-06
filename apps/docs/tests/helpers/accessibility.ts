import { AxeBuilder } from '@axe-core/playwright';
import { executableOptions, installedChromium } from '@microeinhundert/test-kit/features/browsers/lib/installed-chromium.ts';
import type { Result } from 'axe-core';
import { Array, Duration, Effect } from 'effect';
import { type Browser, type BrowserContext, type BrowserContextOptions, chromium, type Page } from 'playwright';

import { waitedInTime, withinTime } from '#tests/helpers/settled-in-time.ts';

/**
 * The axe rule tags the pages are checked for: WCAG 2.2 at level AA, as the repository's other browser checks run them,
 * every success criterion of levels A and AA from WCAG 2.0, 2.1 and 2.2; and axe's best
 * practices, which hold the headings to their order (`heading-order`) and the landmarks to one `main`.
 */
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/**
 * The best practice the pages are not held to: fumadocs puts the table of contents' links outside any landmark.
 */
const SKIPPED_RULES = ['region'];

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
 * How long a page of the built site may take to load until its network is idle, on a loaded machine.
 */
const PAGE_LOAD_TIMEOUT = Duration.seconds(15);

/**
 * How long axe may take to check one page.
 */
const AXE_CHECK_TIMEOUT = Duration.seconds(30);

/**
 * How long any other wait of a page in a context may take when its caller gives it no timeout of its own, such as a
 * click waiting for its element: Playwright's own default is 30 s.
 */
const PAGE_WAIT_TIMEOUT = Duration.seconds(5);

/**
 * A colour scheme a reader's system may prefer, which the site's theme follows.
 */
export type ColorScheme = 'dark' | 'light';

/**
 * The colour schemes the site is checked in.
 */
export const COLOR_SCHEMES: readonly ColorScheme[] = ['light', 'dark'];

/**
 * How each violation axe found is reported: the page and scheme, its rule, its impact, what it asks for and the
 * elements that break it.
 */
const violationText = (where: string) => {
  return (violation: Result) => {
    const elements = Array.join(
      Array.map(violation.nodes, (node) => {
        return Array.join(Array.map(node.target, globalThis.String), ' | ');
      }),
      ', ',
    );

    return `${where}: axe ${violation.id} (${violation.impact ?? 'unknown impact'}): ${violation.help} at ${elements}`;
  };
};

/**
 * Playwright's Chromium for the scope, closed when it ends: Playwright's own launch, or the build `installedChromium` finds
 * installed where the one the pinned Playwright wants is missing.
 */
export const scopedBrowser = Effect.acquireRelease(
  Effect.flatMap(installedChromium(chromium.executablePath()), (executable) => {
    return Effect.promise(() => {
      return chromium.launch({
        ...executableOptions(executable),
        timeout: Duration.toMillis(LAUNCH_TIMEOUT),
      });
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
 * A page of the context showing the URL once its network is idle, for the scope; fails naming the page when it does
 * not load within `PAGE_LOAD_TIMEOUT`.
 */
export const scopedPage = (context: BrowserContext, url: string) => {
  return Effect.acquireRelease(
    Effect.promise(() => {
      return context.newPage();
    }),
    (page) => {
      return Effect.promise(() => {
        return page.close();
      });
    },
  ).pipe(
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

/**
 * The violations axe finds on a page as it is, failing naming the page when axe takes longer than `AXE_CHECK_TIMEOUT`
 * on the live clock.
 */
const pageViolations = (page: Page, url: string) => {
  return Effect.promise(() => {
    return new AxeBuilder({
      page,
    })
      .withTags(AXE_TAGS)
      .disableRules(SKIPPED_RULES)
      .analyze();
  }).pipe(
    withinTime({
      awaited: "axe's check",
      page: url,
      timeout: AXE_CHECK_TIMEOUT,
    }),
  );
};

/**
 * The violations axe finds (WCAG 2.2 AA and its best practices) on each of the given URLs in one colour scheme, once
 * each page has loaded.
 */
export const accessibilityProblems = Effect.fn('accessibilityProblems')(function* (browser: Browser, scheme: ColorScheme, urls: readonly string[]) {
  const context = yield* scopedContext(browser, {
    colorScheme: scheme,
  });

  const problems = yield* Effect.forEach(
    urls,
    Effect.fnUntraced(function* (url: string) {
      const page = yield* scopedPage(context, url);
      const results = yield* pageViolations(page, url);

      return Array.map(results.violations, violationText(`${url} (${scheme})`));
    }, Effect.scoped),
    {
      concurrency: 4,
    },
  );

  return Array.flatten(problems);
}, Effect.scoped);
