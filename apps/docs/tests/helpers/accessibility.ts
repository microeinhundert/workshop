import { axeProblems, checkedPage, scopedContext, scopedPage, withinTime } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect } from 'effect';
import type { Browser, Page } from 'playwright';

import { pagesAtOnce } from '#tests/helpers/pages-at-once.ts';

/**
 * The best practice the pages are not held to: fumadocs puts the table of contents' links outside any landmark.
 */
const SKIPPED_RULES = ['region'];

/**
 * How long axe may take to check one page.
 */
const AXE_CHECK_TIMEOUT = Duration.seconds(30);

/**
 * A colour scheme a reader's system may prefer, which the site's theme follows.
 */
export type ColorScheme = 'dark' | 'light';

/**
 * The colour schemes the site is checked in.
 */
export const COLOR_SCHEMES: readonly ColorScheme[] = ['light', 'dark'];

/**
 * The violations axe finds on a page as it is, failing naming the page
 * when axe takes longer than `AXE_CHECK_TIMEOUT` on the live clock.
 */
const pageViolations = (page: Page, url: string, scheme: ColorScheme) => {
  const label = `${url} (${scheme})`;

  return checkedPage(page, label, {
    bestPractices: true,
    skippedRules: SKIPPED_RULES,
  }).pipe(
    withinTime({
      awaited: "axe's check",
      page: label,
      timeout: AXE_CHECK_TIMEOUT,
    }),
  );
};

/**
 * The violations axe finds on a page that is open, as lines a test prints.
 */
export const pageProblems = Effect.fn('pageProblems')(function* (page: Page, url: string, scheme: ColorScheme) {
  const results = yield* pageViolations(page, url, scheme);

  return axeProblems(results.violations, `${url} (${scheme})`);
});

/**
 * The violations axe finds (WCAG 2.2 AA and its best practices, which hold the headings to their order and the
 * landmarks to one `main`) on each of the given URLs in one colour scheme, once each page has loaded.
 */
export const accessibilityProblems = Effect.fn('accessibilityProblems')(function* (browser: Browser, scheme: ColorScheme, urls: readonly string[]) {
  const context = yield* scopedContext(browser, {
    colorScheme: scheme,
  });

  const problems = yield* Effect.forEach(
    urls,
    Effect.fnUntraced(function* (url: string) {
      const page = yield* scopedPage(context, url);

      return yield* pageProblems(page, url, scheme);
    }, Effect.scoped),
    {
      concurrency: yield* pagesAtOnce,
    },
  );

  return Array.flatten(problems);
}, Effect.scoped);
