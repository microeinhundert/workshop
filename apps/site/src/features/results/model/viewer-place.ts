import { Array, Number, Option, Schema } from 'effect';

import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';

/**
 * The key of an image as an address names it (`?image=` of a library URL): its draft and request (`imageKey`).
 */
export const ImageKeySchema = Schema.NonEmptyString;

/**
 * Where a viewer is: the key of the image it shows, which the address names (`?image=`), and the position it last
 * showed an image at, which the page keeps in its Model, so the neighbour of an image that left can take its place.
 */
export interface ViewerPlace {
  readonly index: Option.Option<number>;
  readonly key: Option.Option<string>;
}

/**
 * The key of the image at a position of the images a viewer shows, or none when no image is at that position.
 */
export const keyAt = (images: readonly ViewerImage[], index: number): Option.Option<string> => {
  return Option.map(Array.get(images, index), imageKey);
};

/**
 * The position of the image of a key among the images a viewer shows, if it is among them.
 */
const positionOf = (images: readonly ViewerImage[], key: Option.Option<string>) => {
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
