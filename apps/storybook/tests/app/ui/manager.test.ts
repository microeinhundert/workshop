import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Effect, String } from 'effect';

import type { ColorScheme } from '#src/shared/lib/color-scheme.ts';
import { FIXTURE_PATH, fixtureStorybookLayer } from '#tests/helpers/fixture-storybook.ts';
import { type Drawn, entryColorsOf, focusLineOf, halvesOf, halvesOn, storyWindowOf } from '#tests/helpers/shown-frame.ts';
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
    'follows the system in both halves while it is open, and leaves the panel as the reader has it',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/story/plain-note--main', {
          colorScheme: 'light',
        });

        const preview = yield* previewOf(page);

        const panel = page.getByRole('tab', {
          name: 'Controls',
        });

        yield* Effect.promise(() => {
          return preview.getByText('Plain').waitFor();
        });

        const atFirst = yield* Effect.promise(() => {
          return panel.isVisible();
        });

        yield* Effect.promise(() => {
          return page.keyboard.press('Alt+KeyA');
        });

        yield* Effect.promise(() => {
          return panel.waitFor();
        });

        yield* Effect.promise(() => {
          return page.emulateMedia({
            colorScheme: 'dark',
          });
        });

        const afterwards = yield* Effect.promise(() => {
          return panel.isVisible();
        });

        yield* clickEntry(page, 'plain-note--docs');
        const dark = yield* halvesOn(page, DARK.ground);

        yield* Effect.promise(() => {
          return page.emulateMedia({
            colorScheme: 'light',
          });
        });
        const light = yield* halvesOn(page, LIGHT.ground);

        assert.deepStrictEqual([atFirst, afterwards], [false, true]);
        assert.deepStrictEqual(dark, [DARK, DARK]);
        assert.deepStrictEqual(light, [LIGHT, LIGHT]);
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
