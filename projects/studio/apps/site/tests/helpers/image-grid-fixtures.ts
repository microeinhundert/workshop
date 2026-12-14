import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Option, Schema } from 'effect';

import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { ImageGrid } from '#src/features/results/ui/image-grid/image-grid.ts';
import { cardImage } from '#tests/helpers/card-image.ts';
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
 * Thirty images of a later day than {@link IMAGES}: more than the first screen of a section, `crowd-1` the newest.
 */
export const CROWD = Array.map(Array.range(1, 30), (place) => {
  return cardImage(
    imageCard(`crowd-${place}`, {
      created: '2026-11-20',
    }),
  );
});

/**
 * Images listed out of the order of their days, as favorites are by when they were starred: one of Nov 20, one of
 * Nov 5, then another of Nov 20, so Nov 20 runs twice.
 */
export const INTERLEAVED = Array.map(
  [
    imageCard('starred-last', {
      created: '2026-11-20T18:00:00Z',
    }),
    imageCard('starred-between', {
      created: '2026-11-05',
    }),
    imageCard('starred-first', {
      created: '2026-11-20T09:00:00Z',
    }),
  ],
  cardImage,
);

/**
 * The listings a {@link GridHost} can draw: `few` is {@link IMAGES}, `crowded` is {@link CROWD} before them and
 * `interleaved` is {@link INTERLEAVED}.
 */
const GridListingSchema = Schema.Literals(['few', 'crowded', 'interleaved']);

/**
 * The images of each listing a {@link GridHost} can draw.
 */
const LISTINGS = LookupTable.make<typeof GridListingSchema.Type, readonly ViewerImage[]>({
  crowded: Array.appendAll(CROWD, IMAGES),
  few: IMAGES,
  interleaved: INTERLEAVED,
});

/**
 * Whether the grid sections its images by day, the listing it draws and, if a viewer covers it, whether that viewer is
 * `kept` open or `closing`: the tile of the last image of {@link IMAGES} opened it.
 */
export const GridHostProps = Schema.Struct({
  byDay: Schema.Boolean,
  listing: GridListingSchema,
  viewer: Schema.optionalKey(Schema.Literals(['closing', 'kept'])),
});

/**
 * The tile that opened the viewer a {@link GridHost} is told of: the last image of {@link IMAGES}.
 */
const openerFor = (viewer: typeof GridHostProps.Type.viewer) => {
  return Option.flatMap(Option.fromUndefinedOr(viewer), (state) => {
    return Option.map(Array.last(IMAGES), (image) => {
      return {
        image: imageKey(image),
        isClosing: state === 'closing',
        opening: 1,
      };
    });
  });
};

/**
 * The message the grid sends to open the image at a position.
 */
export const GridHostMessage = UiSchema.TaggedEnum({
  OpenedImage: {
    index: Schema.Finite,
  },
});

/**
 * A component that draws the grid of one of the {@link LISTINGS} and keeps the position it last opened.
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
          images: LISTINGS.get(h.props.listing),
          layout: 'images',
          state: {
            enter: 'none',
            opener: openerFor(h.props.viewer),
            selection: Option.none(),
          },
        },
      }),
    );
  },
});
