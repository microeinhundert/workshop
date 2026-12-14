import { Array, Function, Number, Option, Schema } from 'effect';

import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { type ImageKey, ImageKeySchema } from '#src/shared/model/image-key.ts';

/**
 * Where a viewer is: the key of the image it shows, which the address names (`?image=`), and the position it last
 * showed an image at, which the page keeps in its Model, so the neighbour of an image that left can take its place.
 */
export interface ViewerPlace {
  readonly index: Option.Option<number>;
  readonly key: Option.Option<ImageKey>;
}

/**
 * The key of the image at a position of the images a viewer shows, or none when no image is at that position.
 */
export const keyAt = (images: readonly ViewerImage[], index: number): Option.Option<ImageKey> => {
  return Option.map(Array.get(images, index), imageKey);
};

/**
 * The position of the image of a key among the images a viewer shows, if it is among them.
 */
const positionOf = (images: readonly ViewerImage[], key: Option.Option<ImageKey>) => {
  return Option.flatMap(key, (shown) => {
    return Array.findFirstIndex(images, (image) => {
      return imageKey(image) === shown;
    });
  });
};

/**
 * The position a viewer shows among the images it has now: its image's, wherever images added or removed around it
 * moved it, or else the position it last showed, kept within the images, so the neighbour of an image that left takes
 * its place. A viewer without images, or one that never showed an image whose key is not among them, has none.
 */
export const viewerPosition = (place: ViewerPlace, images: readonly ViewerImage[]): Option.Option<number> => {
  return Option.orElse(positionOf(images, place.key), () => {
    return Option.flatMap(place.index, (index) => {
      return Option.map(Array.last(images), () => {
        return Number.min(index, images.length - 1);
      });
    });
  });
};

/**
 * What a page with a viewer knows of where it is: the image its address opens in the viewer, if any (`?image=`).
 */
export interface ViewerAddress {
  readonly image?: ImageKey;
}

/**
 * What a page with a viewer remembers of where it is: the position the viewer last showed an image at.
 */
export interface ViewerMemory {
  readonly shownAt: Option.Option<number>;
}

/**
 * Where the viewer of a page is: at the image its address names, and the position it last showed.
 */
export const viewerPlace = (address: ViewerAddress, memory: ViewerMemory): ViewerPlace => {
  return {
    index: memory.shownAt,
    key: Option.fromUndefinedOr(address.image),
  };
};

/**
 * The tile that opened a viewer, which a page remembers: the image it showed and whether the viewer is closing.
 */
export const OpenerTileSchema = Schema.Struct({
  image: ImageKeySchema,
  isClosing: Schema.Boolean,
});

/**
 * The tile that opened a viewer, as {@link OpenerTileSchema} reads it.
 */
export type OpenerTile = typeof OpenerTileSchema.Type;

/**
 * The tile of an image that opens a viewer, whose close has not been asked for.
 */
export const openingTile = (image: ImageKey): OpenerTile => {
  return {
    image,
    isClosing: false,
  };
};

/**
 * The tile that opened a viewer once its close was asked for.
 */
export const closingTile = (tile: OpenerTile): OpenerTile => {
  return {
    ...tile,
    isClosing: true,
  };
};

/**
 * What a page remembers of the tile that opened its viewer: the tile, until the viewer's close has played out, and how
 * many times the viewer opened, moved to another image or was asked to close, which tells one request to keep that
 * tile drawn from the next.
 */
export interface OpenerMemory {
  readonly opener: Option.Option<OpenerTile>;
  readonly opening: number;
}

/**
 * The tile that opened the viewer now over a grid, which the grid keeps drawn: its image, the opening it was kept for
 * and whether the viewer is closing, as the tile takes focus once it is drawn.
 */
export interface Opener extends OpenerTile {
  readonly opening: number;
}

/**
 * The tile that opened the viewer, from the page's memory: which the grid under the viewer keeps drawn so the viewer's
 * close, which gives focus back to that tile as it starts, finds it; none once the close has played out.
 */
export const openerOf = (memory: OpenerMemory): Option.Option<Opener> => {
  return Option.map(memory.opener, (tile) => {
    return {
      ...tile,
      opening: memory.opening,
    };
  });
};

/**
 * The images a viewer shows.
 */
export interface ViewerImages {
  readonly images: readonly ViewerImage[];
}

/**
 * Whether a viewer is open and the position it shows: open while its address names an image and it has a position
 * among its images ({@link viewerPosition}), at that position, which is the first while it has none.
 */
export interface ViewerOpening {
  readonly open: boolean;
  readonly shown: number;
}

/**
 * A viewer's images with whether it is open and the position it shows, at its place.
 */
export const openedViewer = <Images extends ViewerImages>(place: ViewerPlace, images: Images): Images & ViewerOpening => {
  const position = viewerPosition(place, images.images);

  return {
    ...images,
    open: Option.isSome(place.key) && Option.isSome(position),
    shown: Option.getOrElse(position, Function.constant(0)),
  };
};

/**
 * The fields a page with a viewer keeps in its Model: the tile that opened the viewer (`opener`), how many times the
 * viewer opened, moved to another image or was asked to close (`opening`), and the position it last showed an image
 * at (`shownAt`), never a copy of the image, which the address names.
 */
export const VIEWER_MEMORY_FIELDS = {
  opener: Schema.Option(OpenerTileSchema),
  opening: Schema.Int,
  shownAt: Schema.Option(Schema.Int),
};

/**
 * What a page with a viewer keeps in its Model, as {@link VIEWER_MEMORY_FIELDS} read it.
 */
export interface ViewerPageMemory extends OpenerMemory, ViewerMemory {}

/**
 * What a page remembers of a viewer that never opened.
 */
export const FRESH_VIEWER_MEMORY: ViewerPageMemory = {
  opener: Option.none(),
  opening: 0,
  shownAt: Option.none(),
};

/**
 * The memory once the tile of an image at a position opened the viewer: that tile is kept drawn, as a new request,
 * and the viewer shows the position.
 */
export const openedViewerAt = (memory: ViewerPageMemory, image: ImageKey, index: number): ViewerPageMemory => {
  return {
    opener: Option.some(openingTile(image)),
    opening: Number.increment(memory.opening),
    shownAt: Option.some(index),
  };
};

/**
 * The memory once the image the address names was replaced by another, or by none: a new request to keep the opener
 * tile in range.
 */
export const replacedViewerImage = (memory: ViewerPageMemory): ViewerPageMemory => {
  return {
    ...memory,
    opening: Number.increment(memory.opening),
  };
};

/**
 * The memory once the viewer was asked to close: its opener tile is closing, as a new request, so the close gives
 * focus back to it.
 */
export const closingViewer = (memory: ViewerPageMemory): ViewerPageMemory => {
  return {
    ...memory,
    opener: Option.map(memory.opener, closingTile),
    opening: Number.increment(memory.opening),
  };
};

/**
 * The memory once the viewer's close has played out: no tile is kept drawn for it.
 */
export const closedViewer = (memory: ViewerPageMemory): ViewerPageMemory => {
  return {
    ...memory,
    opener: Option.none(),
  };
};

/**
 * The memory once the viewer moved to the image at another position: it shows that position, as a new request to keep
 * the opener tile in range.
 */
export const shownViewerAt = (memory: ViewerPageMemory, index: number): ViewerPageMemory => {
  return {
    ...memory,
    opening: Number.increment(memory.opening),
    shownAt: Option.some(index),
  };
};
