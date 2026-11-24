import { Array, Number, Option } from 'effect';

import type { ViewerImage } from '#src/features/results/model/viewer-image.ts';

/**
 * An open viewer: the position of the image it was opened at, and the request IDs of the images it was opened over.
 */
export interface OpenedViewer {
  readonly index: number;
  readonly over: readonly string[];
}

/**
 * The request ID an image is told apart by in a grid.
 */
const imageId = (image: ViewerImage) => {
  return image.favorite.requestId;
};

/**
 * Opens the viewer at the image at a position of the images it shows.
 */
export const openViewer = (images: readonly ViewerImage[], index: number): OpenedViewer => {
  return {
    index,
    over: Array.map(images, imageId),
  };
};

/**
 * Whether any of the images is one the viewer was opened over.
 */
const showsAnyOf = (viewer: OpenedViewer, images: readonly ViewerImage[]) => {
  return Array.some(images, (image) => {
    return Array.contains(viewer.over, imageId(image));
  });
};

/**
 * The image an open viewer shows first among the images it has: the one it was opened at, or the last one once
 * deletions have shortened the list below it. A viewer none of whose images are left is closed, so a list that empties
 * and fills again with other images does not reopen it.
 */
export const viewerStart = (opened: Option.Option<OpenedViewer>, images: readonly ViewerImage[]): Option.Option<number> => {
  return Option.flatMap(opened, (viewer) => {
    if (!showsAnyOf(viewer, images)) {
      return Option.none();
    }

    return Option.some(
      Number.clamp(viewer.index, {
        maximum: images.length - 1,
        minimum: 0,
      }),
    );
  });
};
