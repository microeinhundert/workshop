import { Array, Function, Option, Schema } from 'effect';

import { pressedSelection } from '#src/features/results/model/image-selection.ts';
import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { type ImageKey, ImageKeysSchema } from '#src/shared/model/image-key.ts';

/**
 * Whether the library page selects images: it does not, it selects the images of the keys, or a download or a deletion
 * of the images selected runs, which the Select button must not cut off. A run belongs to a selection, so a page that
 * does not select images has none.
 */
export const LibrarySelectingSchema = Schema.TaggedUnion({
  NotSelecting: {},
  Running: {
    keys: ImageKeysSchema,
  },
  Selecting: {
    keys: ImageKeysSchema,
  },
});

/**
 * Whether the library page selects images.
 */
export type LibrarySelecting = typeof LibrarySelectingSchema.Type;

/**
 * The page does not select images.
 */
export const NOT_SELECTING: LibrarySelecting = LibrarySelectingSchema.cases.NotSelecting.make({});

/**
 * The page selecting the images of the keys with no run in flight.
 */
const selecting = (keys: readonly ImageKey[]): LibrarySelecting => {
  return LibrarySelectingSchema.cases.Selecting.make({
    keys,
  });
};

/**
 * The keys of the images selected, none while the page does not select images.
 */
export const selectedKeys = LibrarySelectingSchema.match({
  NotSelecting: Function.constant(Option.none<readonly ImageKey[]>()),
  Running: ({ keys }) => {
    return Option.some(keys);
  },
  Selecting: ({ keys }) => {
    return Option.some(keys);
  },
});

/**
 * Whether a download or a deletion of the images selected runs.
 */
export const isSelectionBusy = (state: LibrarySelecting) => {
  return LibrarySelectingSchema.guards.Running(state);
};

/**
 * The page after the Select button was pressed: it starts selecting, with no image, while it does not select, and
 * stops while it does; a run in flight is not cut off.
 */
export const toggledSelecting = LibrarySelectingSchema.match({
  NotSelecting: () => {
    return selecting([]);
  },
  Running: Function.identity<LibrarySelecting>,
  Selecting: Function.constant(NOT_SELECTING),
});

/**
 * The page after the selection's bar said a run started: the images selected stay selected under the run; a page that
 * does not select images has no run.
 */
export const startedRun = LibrarySelectingSchema.match({
  NotSelecting: Function.constant(NOT_SELECTING),
  Running: Function.identity<LibrarySelecting>,
  Selecting: ({ keys }): LibrarySelecting => {
    return LibrarySelectingSchema.cases.Running.make({
      keys,
    });
  },
});

/**
 * The page after the selection's bar said its run ended: the images selected stay selected, with no run.
 */
export const endedRun = LibrarySelectingSchema.match({
  NotSelecting: Function.constant(NOT_SELECTING),
  Running: ({ keys }) => {
    return selecting(keys);
  },
  Selecting: Function.identity<LibrarySelecting>,
});

/**
 * The page after the image at a position of the listing was pressed while it selects images: that image toggled
 * (`pressedSelection`), whether a run is in flight or not.
 */
export const pressedImage = (images: readonly ViewerImage[], index: number) => {
  return LibrarySelectingSchema.match({
    NotSelecting: Function.constant(NOT_SELECTING),
    Running: (state): LibrarySelecting => {
      return {
        ...state,
        keys: pressedSelection(state.keys, images, index),
      };
    },
    Selecting: (state): LibrarySelecting => {
      return {
        ...state,
        keys: pressedSelection(state.keys, images, index),
      };
    },
  });
};

/**
 * The page after a deletion ended with the images it deleted: every selected image it did not delete stays selected,
 * whether it failed or was never addressed (it is not on the page shown), and the page stops selecting once none is
 * left.
 */
export const deletedSelected = (deleted: readonly ImageKey[]) => {
  return (state: LibrarySelecting): LibrarySelecting => {
    return Option.match(selectedKeys(state), {
      onNone: Function.constant(NOT_SELECTING),
      onSome: (keys) => {
        const remaining = Array.difference(keys, deleted);

        if (Array.isReadonlyArrayEmpty(remaining)) {
          return NOT_SELECTING;
        }

        return selecting(remaining);
      },
    });
  };
};
