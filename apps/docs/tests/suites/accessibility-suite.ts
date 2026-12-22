import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBrowser, scopedContext, scopedPage } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, pipe, String } from 'effect';
import { HttpServer } from 'effect/http';
import type { Browser } from 'playwright';
import { DOCS_TITLE, SITE_BASE } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { accessibilityProblems, COLOR_SCHEMES, type ColorScheme, pageProblems } from '#tests/helpers/accessibility.ts';
import { selectedPagePaths } from '#tests/helpers/built-site.ts';
import { builtSiteLayer, servedText } from '#tests/helpers/served-site.ts';

/**
 * How long checking every page in both themes may take: about two minutes on a quiet machine, for some 60 pages twice.
 */
const AXE_TIMEOUT = Duration.toMillis(Duration.minutes(10));

/**
 * Addresses with no page: one beside the docs, one below them, which the browser tries to load as a docs page first.
 */
const MISSING_PATHS = ['no-such-page', 'docs/no-such-page'];

/**
 * The title, the heading, the theme and the accessibility problems of the page the site answers an address without a
 * page with, for a reader whose system prefers the colour scheme. GitHub Pages answers such an address, and the data
 * the browser asks for below the docs, with `404.html`, which the tests' server does not.
 */
const missingPage = Effect.fn('missingPage')(function* (browser: Browser, url: string, scheme: ColorScheme) {
  const context = yield* scopedContext(browser, {
    colorScheme: scheme,
  });

  const body = yield* servedText('404.html');

  yield* Effect.promise(() => {
    return context.route(`${url}*`, (route) => {
      return route.fulfill({
        body,
        contentType: 'text/html',
        status: 404,
      });
    });
  });

  const page = yield* scopedPage(context, url);

  const heading = yield* Effect.promise(() => {
    return page.getByRole('heading').first().textContent();
  });

  const title = yield* Effect.promise(() => {
    return page.title();
  });

  const theme = yield* Effect.promise(() => {
    return page.locator('html').evaluate((root) => {
      return getComputedStyle(root).colorScheme;
    });
  });

  const problems = yield* pageProblems(page, url, scheme);

  return {
    heading,
    problems,
    theme,
    title,
  };
}, Effect.scoped);

/**
 * Registers the suite that runs axe on every page of the built sub-site, in the light and the dark theme, and on
 * the page for an address without one: every page the docs source lists must be built.
 */
export const accessibilitySuite = () => {
  // The live clock, so that the caps of the page waits (`withinTime`) run out.
  layer(builtSiteLayer, {
    excludeTestServices: true,
  })('The built site in a browser, checked for accessibility', (it) => {
    it.effect(
      'passes axe for WCAG 2.2 AA and its best practices, headings in order, on every page in the light and the dark theme',
      () => {
        return Effect.gen(function* () {
          const { complete, paths } = yield* selectedPagePaths;
          const browser = yield* scopedBrowser;

          const urls = yield* HttpServer.addressFormattedWith((origin) => {
            return Effect.succeed(
              Array.map(paths, (path) => {
                return pipe(origin, String.concat(SITE_BASE), String.concat(path));
              }),
            );
          });

          const problems = yield* Effect.forEach(
            COLOR_SCHEMES,
            (scheme) => {
              return accessibilityProblems(browser, scheme, urls);
            },
            {
              concurrency: 1,
            },
          );

          assert.isAtLeast(urls.length, complete ? docsSource.getPages().length : 1);
          assert.deepStrictEqual(Array.flatten(problems), []);
        });
      },
      AXE_TIMEOUT,
    );

    it.effect.each(
      Array.cartesianWith(MISSING_PATHS, COLOR_SCHEMES, (path, scheme) => {
        return {
          path,
          scheme,
        };
      }),
    )(
      'answers the address /$path, which has no page, with a page that says so and passes axe in the $scheme theme',
      ({ path, scheme }) => {
        return Effect.gen(function* () {
          const browser = yield* scopedBrowser;

          const url = yield* HttpServer.addressFormattedWith((origin) => {
            return Effect.succeed(pipe(origin, String.concat(SITE_BASE), String.concat(path)));
          });

          const missing = yield* missingPage(browser, url, scheme);

          assert.deepStrictEqual(missing, {
            heading: 'There is no page here',
            problems: [],
            theme: scheme,
            title: `Not found | ${DOCS_TITLE}`,
          });
        });
      },
      BROWSER_CASE_TIMEOUT,
    );
  });
};
