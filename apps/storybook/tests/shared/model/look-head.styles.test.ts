import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Effect } from 'effect';
import type { Frame, Locator } from 'playwright';

import type { ColorScheme } from '#src/shared/lib/color-scheme.ts';
import { fixtureStorybookLayer } from '#tests/helpers/fixture-storybook.ts';
import { paleTextsOf } from '#tests/helpers/shown-frame.ts';
import { clickEntry, opened, previewOf } from '#tests/helpers/shown-storybook.ts';

/**
 * A docs page.
 */
const DOCS = '?path=/docs/plain-note--docs';

/**
 * Both schemes.
 */
const SCHEMES: readonly {
  readonly scheme: ColorScheme;
}[] = [
  {
    scheme: 'light',
  },
  {
    scheme: 'dark',
  },
];

/**
 * The ink of text on the light paper.
 */
const INK = 'rgb(22, 23, 27)';

/**
 * The colour a text is written in.
 */
const inkOf = (text: Locator) => {
  return Effect.promise(() => {
    return text.evaluate((element) => {
      return getComputedStyle(element).color;
    });
  });
};

/**
 * The row of a prop in the table of a docs page, which has made-up ones until it is read.
 */
const propOf = (preview: Frame) => {
  return preview.getByRole('row', {
    name: 'isHidden',
  });
};

// The live clock, so that the limits of the server and of the page waits run out.
layer(fixtureStorybookLayer, {
  excludeTestServices: true,
  timeout: BROWSER_CASE_TIMEOUT,
})('The styles of both heads', (it) => {
  it.effect.each(SCHEMES)(
    'has no text too pale to read, on a docs page, in the controls and beside the steps of a story, where the system is $scheme',
    ({ scheme }) => {
      return Effect.gen(function* () {
        const { page } = yield* opened(DOCS, {
          colorScheme: scheme,
        });

        const preview = yield* previewOf(page);

        yield* Effect.promise(() => {
          return propOf(preview).waitFor();
        });
        const onDocs = yield* paleTextsOf(page);

        yield* clickEntry(page, 'plain-note--main');
        yield* Effect.promise(() => {
          return page.keyboard.press('Alt+KeyA');
        });
        yield* Effect.promise(() => {
          return page.getByText('True').waitFor();
        });
        const inControls = yield* paleTextsOf(page);

        yield* Effect.promise(() => {
          return page
            .getByRole('tab', {
              name: 'Interactions',
            })
            .click();
        });
        yield* Effect.promise(() => {
          return page.getByLabel('Story status: Pass').waitFor();
        });
        const besideSteps = yield* paleTextsOf(page);

        assert.deepStrictEqual([onDocs, inControls, besideSteps], [[], [], []]);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'names a window size that a story has fixed in the ink of the other names, on a tone of the paper',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/story/plain-note--windowed', {
          colorScheme: 'light',
        });

        const color = yield* Effect.promise(() => {
          return page
            .getByRole('button', {
              name: 'Viewport size set by story parameters',
            })
            .evaluate((element) => {
              const { backgroundColor, color: ink, opacity } = getComputedStyle(element);

              return [backgroundColor, ink, opacity];
            });
        });

        assert.deepStrictEqual(color, ['rgb(236, 235, 228)', 'rgb(85, 88, 95)', '1']);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'sets code in a sentence of a docs page on a tone of the paper',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened(DOCS, {
          colorScheme: 'light',
        });

        const preview = yield* previewOf(page);

        const ground = yield* Effect.promise(() => {
          return preview
            .getByRole('code')
            .filter({
              hasText: 'note.tsx',
            })
            .evaluate((element) => {
              return getComputedStyle(element).backgroundColor;
            });
        });

        assert.strictEqual(ground, 'rgb(236, 235, 228)');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'writes the star of a prop that has to be given in ink, which axe passes over as a single sign',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/story/plain-note--main', {
          colorScheme: 'light',
        });

        yield* Effect.promise(() => {
          return page.keyboard.press('Alt+KeyA');
        });
        const star = yield* inkOf(page.getByTitle('Required').first());

        yield* clickEntry(page, 'plain-note--docs');
        const preview = yield* previewOf(page);
        const starOfDocs = yield* inkOf(propOf(preview).getByTitle('Required'));

        assert.deepStrictEqual([star, starOfDocs], [INK, INK]);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );
});
