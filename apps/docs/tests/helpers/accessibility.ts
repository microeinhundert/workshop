import { AxeBuilder } from '@axe-core/playwright';
import type { Result } from 'axe-core';
import { Array, Effect } from 'effect';
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright';

/**
 * The axe rule tags the pages are checked for: WCAG 2.2 at level AA, as the Site's browser checks run them
 * (`apps/browser-tests`), every success criterion of levels A and AA from WCAG 2.0, 2.1 and 2.2; and axe's best
 * practices, which hold the headings to their order (`heading-order`) and the landmarks to one `main`.
 */
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/**
 * The best practice the pages are not held to: fumadocs puts the table of contents' links outside any landmark.
 */
const SKIPPED_RULES = ['region'];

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
 * Playwright's Chromium for the scope, closed when it ends.
 */
export const scopedBrowser = Effect.acquireRelease(
  Effect.promise(() => {
    return chromium.launch();
  }),
  (browser) => {
    return Effect.promise(() => {
      return browser.close();
    });
  },
);

/**
 * A browser context preferring the colour scheme, for the scope.
 */
const scopedContext = (browser: Browser, scheme: ColorScheme) => {
  return Effect.acquireRelease(
    Effect.promise(() => {
      return browser.newContext({
        colorScheme: scheme,
      });
    }),
    (context) => {
      return Effect.promise(() => {
        return context.close();
      });
    },
  );
};

/**
 * A page of the context showing the URL once its network is idle, for the scope.
 */
const scopedPage = (context: BrowserContext, url: string) => {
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
      return Effect.promise(() => {
        return page.goto(url, {
          waitUntil: 'networkidle',
        });
      });
    }),
  );
};

/**
 * The violations axe finds on a page as it is.
 */
const pageViolations = (page: Page) => {
  return Effect.promise(() => {
    return new AxeBuilder({
      page,
    })
      .withTags(AXE_TAGS)
      .disableRules(SKIPPED_RULES)
      .analyze();
  });
};

/**
 * The violations axe finds (WCAG 2.2 AA and its best practices) on each of the given URLs in one colour scheme, once
 * each page has loaded.
 */
export const accessibilityProblems = Effect.fn('accessibilityProblems')(function* (browser: Browser, scheme: ColorScheme, urls: readonly string[]) {
  const context = yield* scopedContext(browser, scheme);

  const problems = yield* Effect.forEach(
    urls,
    Effect.fnUntraced(function* (url: string) {
      const page = yield* scopedPage(context, url);
      const results = yield* pageViolations(page);

      return Array.map(results.violations, violationText(`${url} (${scheme})`));
    }, Effect.scoped),
    {
      concurrency: 4,
    },
  );

  return Array.flatten(problems);
}, Effect.scoped);
