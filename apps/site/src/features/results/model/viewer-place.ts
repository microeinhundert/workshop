import { Array, Number, Option, Schema } from 'effect';

import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';

/**
 * Where an open viewer is: the key of the image it shows and the position it showed it at, which a page keeps in its
 * Model in place of a copy of the image.
 */
export const ViewerPlaceSchema = Schema.Struct({
  index: Schema.Int,
  key: Schema.String,
});

/**
 * Where an open viewer is, as {@link ViewerPlaceSchema} reads it.
 */
export type ViewerPlace = typeof ViewerPlaceSchema.Type;

/**
 * The place of the image at a position of the images a viewer shows, or none when no image is at that position.
 */
export const placeAt = (images: readonly ViewerImage[], index: number): Option.Option<ViewerPlace> => {
  return Option.map(Array.get(images, index), (image) => {
    return {
      index,
      key: imageKey(image),
    };
  });
};

/**
 * The position a viewer shows among the images it has now: its image's, wherever images added or removed around it
 * moved it, or else the position it was at, kept within the images, so the neighbour of an image that left takes its
 * place. A viewer without images has none, so the page closes it.
 */
export const viewerPosition = (place: Option.Option<ViewerPlace>, images: readonly ViewerImage[]): Option.Option<number> => {
  return Option.flatMap(place, ({ index, key }) => {
    return Option.orElse(
      Array.findFirstIndex(images, (image) => {
        return imageKey(image) === key;
      }),
      () => {
        return Option.map(Array.last(images), () => {
          return Number.min(index, images.length - 1);
        });
      },
    );
  });
};
