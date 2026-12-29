import { checkedPage } from '@microeinhundert/test-kit/browsers';
import { Array, Duration, Effect, pipe, Schedule } from 'effect';
import type { Frame, Page } from 'playwright';

import { previewOf, storyFrameOf } from '#tests/helpers/shown-storybook.ts';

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
 * How both halves of an opened Storybook are drawn: the window round the
 * stories, by its list of them, and the docs page inside it, by its title.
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
 * The heights of a story's box on a docs page and of the window its story is drawn
 * in, in CSS pixels, once the box is as high as expected, or after three seconds.
 */
export const storyBoxOf = Effect.fn('storyBoxOf')(function* (preview: Frame, story: string, height: number) {
  const frame = yield* storyFrameOf(preview, story);

  yield* Effect.promise(() => {
    return frame.getByText('Plain').waitFor();
  });

  return yield* Effect.promise(() => {
    return preview.locator(`#iframe--${story}`).evaluate((element: HTMLIFrameElement) => {
      return {
        box: element.parentElement?.clientHeight,
        window: element.contentWindow?.innerHeight,
      };
    });
  }).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(100)),
      times: 30,
      until: ({ box }) => {
        return box === height;
      },
    }),
  );
});

/**
 * The texts of a page, and of all it holds, that have less contrast than axe asks for, each with what axe says.
 */
export const paleTextsOf = Effect.fn('paleTextsOf')(function* (page: Page) {
  const { violations } = yield* checkedPage(page, page.url());

  return pipe(
    violations,
    Array.filter(({ id }) => {
      return id === 'color-contrast';
    }),
    Array.flatMap(({ nodes }) => {
      return nodes;
    }),
    Array.map(({ failureSummary, html }) => {
      return `${html}: ${failureSummary}`;
    }),
  );
});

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

/**
 * What the reader may set about the frame round a story: how wide
 * the list is, in CSS pixels, and whether the panel is open.
 */
export interface Layout {
  readonly isPanelOpen: boolean;
  readonly list: number;
}

/**
 * How wide the list is, in CSS pixels.
 */
const listWidthOf = (page: Page) => {
  return Effect.promise(() => {
    return page.locator('#storybook-sidebar-region').evaluate((element) => {
      return element.getBoundingClientRect().width;
    });
  });
};

/**
 * The frame's layout beside a story, once the panel is open, or after three seconds.
 */
export const layoutOf = (page: Page) => {
  const isPanelOpen = Effect.promise(() => {
    return page
      .getByRole('tab', {
        name: 'Controls',
      })
      .isVisible();
  });

  return Effect.all(
    {
      isPanelOpen,
      list: listWidthOf(page),
    },
    {
      concurrency: 1,
    },
  ).pipe(
    Effect.repeat({
      schedule: Schedule.spaced(Duration.millis(100)),
      times: 30,
      until: (layout: Layout) => {
        return layout.isPanelOpen;
      },
    }),
  );
};

/**
 * Drags the edge of the list outwards with the mouse, by about so many CSS pixels.
 */
export const widenList = Effect.fn('widenList')(function* (page: Page, by: number) {
  const list = yield* listWidthOf(page);

  yield* Effect.promise(() => {
    return page.mouse.move(list, 300);
  });
  yield* Effect.promise(() => {
    return page.mouse.down();
  });
  yield* Effect.promise(() => {
    return page.mouse.move(list + by, 300, {
      steps: 4,
    });
  });
  yield* Effect.promise(() => {
    return page.mouse.up();
  });
});
