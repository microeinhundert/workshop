import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT, scopedBrowser } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, pipe, String } from 'effect';
import { HttpServer } from 'effect/http';
import { SITE_BASE } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { selectedPagePaths } from '#tests/helpers/built-site.ts';
import { pagesAtOnce } from '#tests/helpers/pages-at-once.ts';
import { landingCodeProblems, PHONE_WIDTHS, scopedWidthContext, TABLE_WIDTHS, tableProblems, widthProblems } from '#tests/helpers/phone-browser.ts';
import { builtSiteLayer } from '#tests/helpers/served-site.ts';

/**
 * How long loading every page at phone width may take: some 60 pages, several at a time.
 */
const PAGES_TIMEOUT = Duration.toMillis(Duration.minutes(5));

/**
 * Registers the suite that loads every page of the built sub-site at phone width and fails on
 * one that is wider than the viewport, on a table that is cut, or whose code breaks inside a
 * word, at a phone's, a tablet's or a laptop's width, and on a name in the landing page's code
 * that breaks on a phone though a line holds it: every page the docs source lists must be built.
 */
export const phoneWidthSuite = () => {
  // The live clock, so that the caps of the measurements in the page (`withinTime`) run out.
  layer(builtSiteLayer, {
    excludeTestServices: true,
  })('The built site on a phone', (it) => {
    it.effect.each(PHONE_WIDTHS)(
      'fits every page into a $width px viewport, with nothing wider than the screen',
      ({ width }) => {
        return Effect.gen(function* () {
          const { complete, paths } = yield* selectedPagePaths;
          const browser = yield* scopedBrowser;
          const context = yield* scopedWidthContext(browser, width);
          const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);

          const problems = yield* Effect.forEach(
            paths,
            (path) => {
              return widthProblems(context, pipe(origin, String.concat(SITE_BASE), String.concat(path)), path);
            },
            {
              concurrency: yield* pagesAtOnce,
            },
          );

          assert.isAtLeast(paths.length, complete ? docsSource.getPages().length : 1);
          assert.deepStrictEqual(Array.flatten(problems), []);
        });
      },
      PAGES_TIMEOUT,
    );

    it.effect.each(TABLE_WIDTHS)(
      'shows every column of every table, no word of its code broken, and the whole command of the landing page, without scrolling sideways, at $width px',
      ({ width }) => {
        return Effect.gen(function* () {
          const { paths } = yield* selectedPagePaths;
          const browser = yield* scopedBrowser;
          const context = yield* scopedWidthContext(browser, width);
          const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);

          const problems = yield* Effect.forEach(
            paths,
            (path) => {
              return tableProblems(context, pipe(origin, String.concat(SITE_BASE), String.concat(path)), path);
            },
            {
              concurrency: yield* pagesAtOnce,
            },
          );

          assert.deepStrictEqual(Array.flatten(problems), []);
        });
      },
      PAGES_TIMEOUT,
    );

    it.effect.each(PHONE_WIDTHS)(
      'breaks no name in the landing page’s code that a line holds, at $width px',
      ({ width }) => {
        return Effect.gen(function* () {
          const browser = yield* scopedBrowser;
          const context = yield* scopedWidthContext(browser, width);
          const origin = yield* HttpServer.addressFormattedWith(Effect.succeed);
          const problems = yield* landingCodeProblems(context, pipe(origin, String.concat(SITE_BASE)));

          assert.deepStrictEqual(problems, []);
        });
      },
      BROWSER_CASE_TIMEOUT,
    );
  });
};
