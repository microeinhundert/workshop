import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { scopedBrowser, scopedPage } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, Path, String } from 'effect';
import type { Page } from 'playwright';

import { assemble } from '#src/app/cli/assemble.ts';
import { LANDING_FILE, NOT_FOUND_FILE } from '#src/app/cli/root-files.ts';
import { accessibilityProblems, COLOR_SCHEMES } from '#tests/helpers/accessibility.ts';
import { writeSitePart, writeSitePartBuild } from '#tests/helpers/fixture-site-part.ts';
import { builtApp, fixtureWorkspace } from '#tests/helpers/fixture-workspace.ts';
import { measureEntries } from '#tests/helpers/in-page-entries.ts';
import { DESKTOP_WIDTH, measured, scopedWidthContext, TABLE_WIDTHS, widthProblems } from '#tests/helpers/phone-browser.ts';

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
      release: {
        package: '@acme/a-project-with-a-long-name',
        version: '12.10.0-a-prerelease-with-a-long-name.128',
      },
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

/**
 * The entries of the first page of the fixture deployment, by their place: two projects and the other part.
 */
const ENTRIES = [0, 1, 2];

/**
 * How every entry of the first page looks now, and whether its one link covers it.
 */
const entriesOf = (page: Page) => {
  return measured({
    awaited: 'the entries of the first page',
    measure: measureEntries,
    page,
    url: page.url(),
  });
};

/**
 * How the entry at the index looks now.
 */
const lookOf = Effect.fnUntraced(function* (page: Page, index: number) {
  const entries = yield* entriesOf(page);
  const entry = yield* Effect.fromOption(Array.get(entries, index));

  return entry.look;
});

/**
 * How the entry at the index looks under the pointer, and while it is pressed; the pointer is let go beside it, so that
 * no link is followed.
 */
const pointedLooks = Effect.fnUntraced(function* (page: Page, index: number) {
  yield* Effect.promise(() => {
    return page.locator('.entry').nth(index).hover();
  });

  const hovered = yield* lookOf(page, index);

  yield* Effect.promise(() => {
    return page.mouse.down();
  });

  const pressed = yield* lookOf(page, index);

  yield* Effect.promise(() => {
    return page.mouse.move(0, 0);
  });
  yield* Effect.promise(() => {
    return page.mouse.up();
  });

  return {
    hovered,
    pressed,
  };
});

/**
 * How the entry at the index looks once the next press of the tab key has reached it.
 */
const focusedLook = Effect.fnUntraced(function* (page: Page, index: number) {
  yield* Effect.promise(() => {
    return page.keyboard.press('Tab');
  });

  return yield* lookOf(page, index);
});

/**
 * The first page of the fixture deployment, open on a laptop.
 */
const openLandingPage = Effect.gen(function* () {
  const pages = yield* rootPageUrls;
  const landing = yield* Effect.fromOption(Array.head(pages));
  const browser = yield* scopedBrowser;
  const context = yield* scopedWidthContext(browser, DESKTOP_WIDTH);

  return yield* scopedPage(context, landing.url);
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

  it.effect(
    'have one link for each entry, which covers it to its corners',
    () => {
      return Effect.gen(function* () {
        const page = yield* openLandingPage;
        const entries = yield* entriesOf(page);

        assert.deepStrictEqual(
          Array.map(entries, ({ links, uncovered }) => {
            return {
              links,
              uncovered,
            };
          }),
          Array.replicate(
            {
              links: 1,
              uncovered: 0,
            },
            ENTRIES.length,
          ),
        );
      });
    },
    BROWSER_TIMEOUT,
  );

  it.effect(
    'mark every entry alike under the pointer and while pressed, each unlike an entry at rest',
    () => {
      return Effect.gen(function* () {
        const page = yield* openLandingPage;
        const atRest = yield* lookOf(page, 0);

        const pointed = yield* Effect.forEach(
          ENTRIES,
          (index) => {
            return pointedLooks(page, index);
          },
          {
            concurrency: 1,
          },
        );

        const first = yield* Effect.fromOption(Array.head(pointed));

        assert.deepStrictEqual(pointed, Array.replicate(first, ENTRIES.length));
        assert.lengthOf(Array.dedupe([atRest.ground, first.hovered.ground, first.pressed.ground]), 3);
      });
    },
    BROWSER_TIMEOUT,
  );

  it.effect(
    'lead the tab key through the entries in their order, and mark each alike with a ring',
    () => {
      return Effect.gen(function* () {
        const page = yield* openLandingPage;
        const atRest = yield* lookOf(page, 0);

        const focused = yield* Effect.forEach(
          ENTRIES,
          (index) => {
            return focusedLook(page, index);
          },
          {
            concurrency: 1,
          },
        );

        const first = yield* Effect.fromOption(Array.head(focused));

        assert.deepStrictEqual(focused, Array.replicate(first, ENTRIES.length));
        assert.strictEqual(atRest.ring, 'none');
        assert.strictEqual(first.ring, 'solid');
      });
    },
    BROWSER_TIMEOUT,
  );

  it.effect.each(TABLE_WIDTHS)(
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
