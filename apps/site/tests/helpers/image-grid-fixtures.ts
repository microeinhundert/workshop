import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Array, Schema } from 'effect';

import { cardImage } from '#src/features/results/model/viewer-image.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * Two images of one day and one of an earlier day.
 */
export const IMAGES = Array.map(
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
export const GridHostProps = Schema.Struct({
  byDay: Schema.Boolean,
});

/**
 * The message the grid sends to open the image at a position.
 */
export const GridHostMessage = UiSchema.TaggedEnum({
  OpenedImage: {
    index: Schema.Finite,
  },
});

/**
 * A component that draws the grid of {@link IMAGES} and keeps the position it last opened.
 */
export const GridHost = Html.component({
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
        onOpen: (index) => {
          return GridHostMessage.OpenedImage({
            index,
          });
        },
        props: {
          byDay: h.props.byDay,
          enter: 'none',
          images: IMAGES,
          layout: 'images',
        },
      }),
    );
  },
});
