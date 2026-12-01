import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, pipe, String } from 'effect';
import { HttpServer } from 'effect/http';

import { SITE_BASE } from '#src/shared/model/docs-site.ts';
import { accessibilityProblems, COLOR_SCHEMES, scopedBrowser } from '#tests/helpers/accessibility.ts';
import { builtPagePaths } from '#tests/helpers/built-site.ts';
import { builtSiteLayer } from '#tests/helpers/served-site.ts';

/**
 * How long checking every page in both themes may take: about two minutes on a quiet machine, for some 60 pages twice.
 */
const AXE_TIMEOUT = Duration.toMillis(Duration.minutes(10));

// The live clock, so that the caps of the page waits (`withinTime`) run out.
layer(builtSiteLayer, {
  excludeTestServices: true,
})('The built site in a browser', (it) => {
  it.effect(
    'passes axe for WCAG 2.2 AA and its best practices, headings in order, on every page in the light and the dark theme',
    () => {
      return Effect.gen(function* () {
        const paths = yield* builtPagePaths;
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

        assert.isAbove(urls.length, 40);
        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    AXE_TIMEOUT,
  );
});
