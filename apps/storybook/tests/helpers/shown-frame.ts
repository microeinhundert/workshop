import { Array, Duration, Effect, Schedule } from 'effect';
import type { Page } from 'playwright';

import { previewOf } from '#tests/helpers/shown-storybook.ts';

/**
 * The ground and the ink of a page, and the face its text is set in.
 */
export interface Drawn {
  readonly font: string;
  readonly ground: string;
  readonly ink: string;
}

/**
 * How an element is drawn, on the nearest ground behind it. It runs in the page, so it stands on its own.
 */
const drawn = (element: Element): Drawn => {
  const { color, fontFamily } = getComputedStyle(element);

  /**
   * The first ground from an element outwards that is no hole.
   */
  const groundOf = (from: Element): string => {
    const { backgroundColor } = getComputedStyle(from);

    if (backgroundColor === 'rgba(0, 0, 0, 0)' && !from.matches('html')) {
      return groundOf(from.parentElement ?? from);
    }

    return backgroundColor;
  };

  return {
    font: fontFamily,
    ground: groundOf(element),
    ink: color,
  };
};

/**
 * How both halves of an opened Storybook are drawn: the window round the stories, by its list of them, and the docs
 * page inside it, by its title.
 */
export const halvesOf = Effect.fn('halvesOf')(function* (page: Page) {
  const preview = yield* previewOf(page);

  return yield* Effect.promise((): Promise<readonly [Drawn, Drawn]> => {
    return Promise.all([
      page
        .getByRole('link', {
          name: 'fixture-repository',
        })
        .evaluate(drawn),
      preview
        .getByRole('heading', {
          level: 1,
        })
        .evaluate(drawn),
    ]);
  });
});

/**
 * How both halves are drawn once they all stand on a ground, or after three seconds.
 */
export const halvesOn = (page: Page, ground: string) => {
  return halvesOf(page).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(100)),
      times: 30,
      until: Array.every((half) => {
        return half.ground === ground;
      }),
    }),
  );
};

/**
 * What marks the element with the focus: the width, the style and the colour of the line round it.
 */
export const focusLineOf = (page: Page) => {
  return Effect.promise(() => {
    return page.locator('*:focus').evaluate((element) => {
      const { outlineColor, outlineStyle, outlineWidth } = getComputedStyle(element);

      return `${outlineWidth} ${outlineStyle} ${outlineColor}`;
    });
  });
};

/**
 * The size of the window a story has, in CSS pixels, and whether the reader sees all of it.
 */
export const storyWindowOf = (page: Page) => {
  return Effect.promise(() => {
    return page.locator('#storybook-preview-iframe').evaluate((element: HTMLIFrameElement) => {
      const { bottom, right } = element.getBoundingClientRect();

      return {
        isWhole: bottom <= innerHeight && right <= innerWidth,
        size: [element.contentWindow?.innerWidth, element.contentWindow?.innerHeight],
      };
    });
  });
};

/**
 * The colours of an entry of the list: its text, its icon and the ground it is given.
 */
export const entryColorsOf = (page: Page, entry: string) => {
  return Effect.promise(() => {
    return page.locator(`[data-item-id="${entry}"]:has(svg[type])`).evaluate((element) => {
      return {
        ground: getComputedStyle(element, '::before').backgroundColor,
        icon: getComputedStyle(element.querySelector('svg[type]') ?? element).color,
        text: getComputedStyle(element).color,
      };
    });
  });
};
