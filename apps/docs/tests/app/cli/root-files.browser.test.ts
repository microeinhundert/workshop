import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { scopedBrowser } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, Path, String } from 'effect';

import { assemble } from '#src/app/cli/assemble.ts';
import { LANDING_FILE, NOT_FOUND_FILE } from '#src/app/cli/root-files.ts';
import { accessibilityProblems, COLOR_SCHEMES } from '#tests/helpers/accessibility.ts';
import { writeSitePart, writeSitePartBuild } from '#tests/helpers/fixture-site-part.ts';
import { builtApp, fixtureWorkspace } from '#tests/helpers/fixture-workspace.ts';
import { PHONE_WIDTHS, scopedWidthContext, widthProblems } from '#tests/helpers/phone-browser.ts';

/**
 * How long assembling the fixture deployment and checking its two root pages in a browser may take.
 */
const BROWSER_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * The root pages of a fixture deployment of two projects, one with a long description, and another part of the site, as
 * `file:` URLs: assembled with the folder's own URL as the base path, so their links, stylesheet and typeface resolve
 * as Pages serves them.
 */
const rootPageUrls = Effect.gen(function* () {
  const { out, root } = yield* fixtureWorkspace([
    builtApp('alpha', 'Alpha'),
    {
      ...builtApp('a-project-with-a-long-name', 'A project with a long name'),
      description: 'What a project with a long description says of itself, long enough to wrap over several lines of a phone and of a laptop.',
    },
  ]);

  yield* writeSitePart(root, 'catalogue', 'catalogue');
  yield* writeSitePartBuild(root, 'catalogue');

  const path = yield* Path.Path;
  const folder = yield* path.toFileUrl(out);
  const base = String.concat(folder.href, '/');

  yield* assemble(root, out, base);

  return Array.map([LANDING_FILE, NOT_FOUND_FILE], (file) => {
    return {
      file,
      url: String.concat(base, file),
    };
  });
});

// The live clock, so that the caps of the page waits (`withinTime`) run out.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('The root pages of the deployment in a browser', (it) => {
  it.effect(
    'pass axe for WCAG 2.2 AA and its best practices in the light and the dark scheme',
    () => {
      return Effect.gen(function* () {
        const pages = yield* rootPageUrls;
        const browser = yield* scopedBrowser;

        const urls = Array.map(pages, (page) => {
          return page.url;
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

        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    BROWSER_TIMEOUT,
  );

  it.effect.each(PHONE_WIDTHS)(
    'fit a $width px viewport, with nothing wider than the screen',
    ({ width }) => {
      return Effect.gen(function* () {
        const pages = yield* rootPageUrls;
        const browser = yield* scopedBrowser;
        const context = yield* scopedWidthContext(browser, width);

        const problems = yield* Effect.forEach(
          pages,
          (page) => {
            return widthProblems(context, page.url, page.file);
          },
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    BROWSER_TIMEOUT,
  );
});
