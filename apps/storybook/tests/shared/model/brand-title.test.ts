import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Effect } from 'effect';
import type { Locator, Page } from 'playwright';

import { brandTitle } from '#src/shared/model/brand-title.ts';
import { fixtureStorybookLayer } from '#tests/helpers/fixture-storybook.ts';
import { opened } from '#tests/helpers/shown-storybook.ts';

/**
 * A window with the list beside the stories, and one whose list is a menu.
 */
const WINDOWS: readonly {
  readonly isPhone: boolean;
  readonly name: string;
  readonly neighbour: string;
  readonly width: number;
}[] = [
  {
    isPhone: false,
    name: 'beside the stories',
    neighbour: 'Settings',
    width: 1280,
  },
  {
    isPhone: true,
    name: 'in the menu of a phone',
    neighbour: 'Close menu',
    width: 375,
  },
];

/**
 * Where something begins and where its middle is, in whole pixels.
 */
const placeOf = (part: Locator) => {
  return Effect.promise(() => {
    return part.evaluate((element) => {
      const { height, x, y } = element.getBoundingClientRect();

      return {
        middle: Math.round(y + height / 2),
        start: Math.round(x),
      };
    });
  });
};

/**
 * The link at the head of the list.
 */
const brandOf = (page: Page) => {
  return page.getByRole('link', {
    name: 'Up to the site of',
  });
};

/**
 * Opens the list, where it is a menu, and waits until it stands still. The pointer then rests on the search field,
 * since the arrow moves under it.
 */
const openList = Effect.fn('openList')(function* (page: Page) {
  yield* Effect.promise(() => {
    return page
      .getByRole('button', {
        name: 'navigation menu',
      })
      .click();
  });

  yield* Effect.promise(() => {
    return page.getByRole('searchbox').click({
      trial: true,
    });
  });
});

// The live clock, so that the limits of the server and of the page waits run out.
layer(fixtureStorybookLayer, {
  excludeTestServices: true,
  timeout: BROWSER_CASE_TIMEOUT,
})('brandTitle', (it) => {
  it.effect.each(WINDOWS)(
    'stands in the columns of the search field, with the button beside it on its line, $name',
    ({ isPhone, neighbour, width }) => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/docs/plain-note--docs', {
          viewport: {
            height: 700,
            width,
          },
        });

        yield* Effect.when(openList(page), Effect.succeed(isPhone));

        const brand = brandOf(page);
        const field = page.getByRole('combobox');

        const [arrow, name, button, glass, text] = yield* Effect.forEach([brand.getByRole('img'), brand.getByTitle('fixture-repository'), page.getByLabel(neighbour).getByRole('img'), field.locator('svg').first(), field.getByRole('searchbox')], placeOf, {
          concurrency: 'unbounded',
        });

        assert.deepStrictEqual([arrow?.start, name?.start], [glass?.start, text?.start]);
        assert.deepStrictEqual([arrow?.middle, name?.middle], [button?.middle, button?.middle]);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'cuts a name too long for the list, and leaves the settings where they are',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/docs/plain-note--docs');
        const settings = page.getByLabel('Settings');
        const before = yield* placeOf(settings);

        yield* Effect.promise(() => {
          return brandOf(page)
            .getByTitle('fixture-repository')
            .evaluate((element) => {
              element.replaceChildren('a-repository-with-quite-a-long-name-for-a-list');
            });
        });
        const after = yield* placeOf(settings);

        assert.deepStrictEqual(after, before);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it('has no arrow and no room for one where no site is above it', () => {
    assert.strictEqual(brandTitle('repository', false), '<span class="brand-name" title="repository">repository</span>');
  });
});
