import { assert, layer } from '@effect/vitest';
import { scopedBrowser } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, pipe, String } from 'effect';
import { HttpServer } from 'effect/http';
import { SITE_BASE } from 'virtual:docs-site';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { accessibilityProblems, COLOR_SCHEMES } from '#tests/helpers/accessibility.ts';
import { selectedPagePaths } from '#tests/helpers/built-site.ts';
import { builtSiteLayer } from '#tests/helpers/served-site.ts';

/**
 * How long checking every page in both themes may take: about two minutes on a quiet machine, for some 60 pages twice.
 */
const AXE_TIMEOUT = Duration.toMillis(Duration.minutes(10));

/**
 * Registers the suite that runs axe on every page of the built sub-site, in the light and the dark theme: every page
 * the docs source lists must be built.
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
  });
};
