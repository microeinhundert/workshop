// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Array, Effect, Schema } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

import styles from '#src/features/results/ui/image-grid/image-grid.module.css';
import grids from '#src/shared/ui/tile-grid/tile-grid.module.css';

/**
 * Two images of one day and one of an earlier day.
 */
const IMAGES = Array.map(
  [
    imageCard('evening', {
      created: '2026-11-18T20:00:00Z',
    }),
    imageCard('morning', {
      created: '2026-11-18T08:00:00Z',
    }),
    imageCard('earlier', {
      created: '2026-11-15',
    }),
  ],
  cardImage,
);

/**
 * Whether the grid sections its images by day.
 */
const GridHostProps = Schema.Struct({
  byDay: Schema.Boolean,
});

/**
 * The message the grid sends to open the image at a position.
 */
const GridHostMessage = UiSchema.TaggedEnum({
  OpenedImage: {
    index: Schema.Finite,
  },
});

/**
 * A component that draws the grid of {@link IMAGES} and keeps the position it last opened.
 */
const GridHost = Html.component({
  message: GridHostMessage,
  model: Schema.Struct({
    opened: Schema.Finite,
  }),
  name: 'GridHost',
  props: GridHostProps,
}).make({
  init: () => {
    return {
      opened: -1,
    };
  },
  update: {
    OpenedImage: ($, { index }) => {
      return $.evolve({
        opened: index,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.output.children(`Opened image ${model.opened}`),
      ImageGrid(h, {
        byDay: h.props.byDay,
        enter: 'none',
        images: IMAGES,
        layout: 'images',
        openAt: (index) => {
          return GridHostMessage.OpenedImage({
            index,
          });
        },
      }),
    );
  },
});

/**
 * Renders the grid on the server and hydrates it; succeeds with its sections, as their headings and tile counts.
 */
const renderedSections = Effect.fn('renderedSections')(function* (byDay: boolean) {
  const { container } = yield* ssr(GridHost, {
    byDay,
  });

  return Array.map(Array.fromIterable(container.querySelectorAll(`.${styles.sections} > .${styles.section}`)), (section) => {
    return [section.querySelector(`.${styles.label}`)?.textContent ?? null, section.querySelectorAll(`.${grids.images} > a`).length];
  });
});

layer(TestHost.layer())('Image grid', (it) => {
  it.effect('sections the images by day under the day as a heading', () => {
    return Effect.gen(function* () {
      const sections = yield* renderedSections(true);

      assert.deepStrictEqual(sections, [
        ['Nov 18, 2026', 2],
        ['Nov 15, 2026', 1],
      ]);
    });
  });

  it.effect('draws every image in one unlabelled section otherwise', () => {
    return Effect.gen(function* () {
      const sections = yield* renderedSections(false);

      assert.deepStrictEqual(sections, [[null, 3]]);
    });
  });

  it.effect('opens the image at its place in the whole grid', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(GridHost, {
        byDay: true,
      });

      yield* play.click(
        HtmlLocator.role('link', {
          name: `Open ${IMAGES[2]?.label ?? ''}`,
        }),
      );

      yield* play.expect(Locator.tag('output')).toHaveText('Opened image 2');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(GridHost, {
        byDay: true,
      });

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
