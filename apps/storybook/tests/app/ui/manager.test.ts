import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Effect, String } from 'effect';
import type { Page } from 'playwright';

import type { ColorScheme } from '#src/shared/lib/color-scheme.ts';
import { FIXTURE_PATH, fixtureStorybookLayer } from '#tests/helpers/fixture-storybook.ts';
import { type Drawn, entryColorsOf, focusLineOf, halvesOf, halvesOn, layoutOf, storyWindowOf, widenList } from '#tests/helpers/shown-frame.ts';
import { clickEntry, opened, previewOf, storyFrameOf } from '#tests/helpers/shown-storybook.ts';

/**
 * The families of the site's text.
 */
const FONT = '"Schibsted Grotesk", ui-sans-serif, system-ui, sans-serif';

/**
 * Ink on paper in the light scheme.
 */
const LIGHT: Drawn = {
  font: FONT,
  ground: 'rgb(247, 246, 242)',
  ink: 'rgb(22, 23, 27)',
};

/**
 * Ink on paper in the dark scheme.
 */
const DARK: Drawn = {
  font: FONT,
  ground: 'rgb(17, 18, 21)',
  ink: 'rgb(237, 236, 231)',
};

/**
 * What a reader sees in each scheme.
 */
const SCHEMES: readonly {
  readonly drawn: Drawn;
  readonly focus: string;
  readonly scheme: ColorScheme;
}[] = [
  {
    drawn: LIGHT,
    focus: '2px solid rgb(42, 70, 176)',
    scheme: 'light',
  },
  {
    drawn: DARK,
    focus: '2px solid rgb(157, 176, 255)',
    scheme: 'dark',
  },
];

/**
 * A docs page.
 */
const DOCS = '?path=/docs/plain-note--docs';

/**
 * Has the reader's system change to a scheme while a docs page is open. Gives how both halves are drawn once they
 * follow, and only then the layout beside the story.
 */
const changedTo = Effect.fn('changedTo')(function* (page: Page, colorScheme: ColorScheme, ground: string) {
  yield* clickEntry(page, 'plain-note--docs');
  yield* Effect.promise(() => {
    return page.emulateMedia({
      colorScheme,
    });
  });
  const halves = yield* halvesOn(page, ground);

  yield* clickEntry(page, 'plain-note--main');
  const layout = yield* layoutOf(page);

  return {
    halves,
    layout,
  };
});

// The live clock, so that the limits of the server and of the page waits run out.
layer(fixtureStorybookLayer, {
  excludeTestServices: true,
  timeout: BROWSER_CASE_TIMEOUT,
})('The look of a Storybook', (it) => {
  it.effect.each(SCHEMES)(
    'is that of the site in both halves, and shows the focus, where the system is $scheme',
    ({ drawn, focus, scheme }) => {
      return Effect.gen(function* () {
        const { page } = yield* opened(DOCS, {
          colorScheme: scheme,
        });

        const halves = yield* halvesOf(page);

        yield* Effect.promise(() => {
          return page.keyboard.press('Tab');
        });
        const line = yield* focusLineOf(page);

        assert.deepStrictEqual(halves, [drawn, drawn]);
        assert.strictEqual(line, focus);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'follows the system in both halves while it is open, and leaves the panel and the list as the reader has them',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/story/plain-note--main', {
          colorScheme: 'light',
        });

        const atFirst = yield* layoutOf(page);
        yield* Effect.promise(() => {
          return page.keyboard.press('Alt+KeyA');
        });
        yield* widenList(page, 60);
        const chosen = yield* layoutOf(page);

        const inDark = yield* changedTo(page, 'dark', DARK.ground);
        const inLight = yield* changedTo(page, 'light', LIGHT.ground);

        yield* Effect.promise(() => {
          return page.reload();
        });
        const reopened = yield* layoutOf(page);

        assert.isFalse(atFirst.isPanelOpen);
        assert.isTrue(chosen.isPanelOpen);
        assert.isAbove(chosen.list, atFirst.list);
        assert.deepStrictEqual(inDark, {
          halves: [DARK, DARK],
          layout: chosen,
        });
        assert.deepStrictEqual(inLight, {
          halves: [LIGHT, LIGHT],
          layout: chosen,
        });
        assert.deepStrictEqual(reopened, chosen);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'marks the chosen entry of the list with the accent alone, and keeps the icons of the others quiet',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened(DOCS, {
          colorScheme: 'light',
        });

        const chosen = yield* entryColorsOf(page, 'plain-note--docs');
        const other = yield* entryColorsOf(page, 'plain-note--main');

        assert.deepStrictEqual(chosen, {
          ground: 'rgb(236, 235, 228)',
          icon: 'rgb(42, 70, 176)',
          text: 'rgb(42, 70, 176)',
        });
        assert.strictEqual(other.icon, 'rgb(85, 88, 95)');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'leads from the name of the repository up to the site',
    () => {
      return Effect.gen(function* () {
        const { base, page } = yield* opened(DOCS);

        yield* Effect.promise(() => {
          return page
            .getByRole('link', {
              name: 'Up to the site of fixture-repository',
            })
            .click();
        });

        assert.strictEqual(page.url(), String.replace(base, FIXTURE_PATH, '/fixture-base'));
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'shows a story whole, at the window size it asks for, where the reader’s own window is smaller',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/story/plain-note--main&globals=viewport.value:small', {
          viewport: {
            height: 400,
            width: 800,
          },
        });

        const preview = yield* previewOf(page);

        yield* Effect.promise(() => {
          return preview.getByText('Plain').waitFor();
        });

        const shown = yield* storyWindowOf(page);

        assert.deepStrictEqual(shown, {
          isWhole: true,
          size: [640, 480],
        });
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'leaves a story the ground of its contributor on a dark docs page',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened(DOCS, {
          colorScheme: 'dark',
        });

        const preview = yield* previewOf(page);
        const story = yield* storyFrameOf(preview, 'plain-note--main');

        yield* Effect.promise(() => {
          return story.getByText('Plain').waitFor();
        });

        const ground = yield* Effect.promise(() => {
          return story.evaluate(() => {
            return getComputedStyle(document.body).backgroundColor;
          });
        });

        assert.strictEqual(ground, 'rgb(255, 255, 255)');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
