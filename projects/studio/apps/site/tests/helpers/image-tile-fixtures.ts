import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { DateTime, Number, Option, Schema } from 'effect';

import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ImageTile } from '#src/features/results/ui/image-tile/image-tile.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';
import { cardImage } from '#tests/helpers/card-image.ts';

/**
 * A ready image with its own page.
 */
export const READY = cardImage(imageCard('ready'));

/**
 * A ready image marked as a favorite.
 */
export const FAVORITE: ViewerImage = {
  ...READY,
  favorite: {
    ...READY.favorite,
    favoritedAt: DateTime.makeUnsafe('2026-11-19'),
  },
};

/**
 * An image still generating, with no page of its own yet.
 */
export const GENERATING: ViewerImage = {
  ...cardImage(
    imageCard('generating', {
      status: 'Generating',
    }),
  ),
  viewUrl: Option.none(),
};

/**
 * An image that did not finish.
 */
export const FAILED = cardImage(
  imageCard('failed', {
    status: 'Failed',
  }),
);

/**
 * The images a test draws a tile of, by name.
 */
export const IMAGES = LookupTable.make<'failed' | 'favorite' | 'generating' | 'ready', ViewerImage>({
  failed: FAILED,
  favorite: FAVORITE,
  generating: GENERATING,
  ready: READY,
});

/**
 * Which of {@link IMAGES} the tile shows.
 */
export const TileHostProps = Schema.Struct({
  enter: Schema.Literals(['none', 'rise']),
  image: Schema.Literals(['failed', 'favorite', 'generating', 'ready']),
});

/**
 * The message the tile sends when it opens its image.
 */
export const TileHostMessage = UiSchema.TaggedEnum({
  OpenedImage: {},
});

/**
 * A component that draws one tile and counts how often it opened its image.
 */
export const TileHost = Html.component({
  message: TileHostMessage,
  model: Schema.Struct({
    opened: Schema.Finite,
  }),
  name: 'TileHost',
  props: TileHostProps,
}).make({
  init: () => {
    return {
      opened: 0,
    };
  },
  update: {
    OpenedImage: ($) => {
      return $.evolve({
        opened: Number.increment,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.output.children(`Opened ${model.opened} times`),
      ImageTile(h, {
        onOpen: TileHostMessage.OpenedImage(),
        props: {
          enter: h.props.enter,
          image: IMAGES.get(h.props.image),
          index: 0,
          priority: 'visible',
          returnsFocus: false,
          selected: Option.none(),
          sizes: '25vw',
        },
      }),
    );
  },
});
