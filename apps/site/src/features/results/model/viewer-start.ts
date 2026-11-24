import { Array, Option } from 'effect';

import { imageKey, type ViewerImage } from '#src/features/results/model/viewer-image.ts';

/**
 * An open viewer: the key of the image it shows, and the keys of the images it showed it among, in their order then.
 */
export interface OpenedViewer {
  readonly over: readonly string[];
  readonly shown: string;
}

/**
 * The viewer showing the image at a position of the images it has, or none when no image is at that position. The
 * grid opens the viewer with it, and the viewer records every image it is swiped to with it.
 */
export const showImage = (images: readonly ViewerImage[], index: number): Option.Option<OpenedViewer> => {
  return Option.map(Array.get(images, index), (image) => {
    return {
      over: Array.map(images, imageKey),
      shown: imageKey(image),
    };
  });
};

/**
 * The images the viewer falls back to, nearest first: the shown image, the ones after it, then the ones before it
 * from the closest back.
 */
const fallbackOrder = (viewer: OpenedViewer) => {
  const position = Option.getOrElse(
    Array.findFirstIndex(viewer.over, (id) => {
      return id === viewer.shown;
    }),
    () => {
      return 0;
    },
  );

  return Array.appendAll(Array.drop(viewer.over, position), Array.reverse(Array.take(viewer.over, position)));
};

/**
 * Where the viewer shows its image among the images it has now. The shown image keeps its place in view when images
 * are added or removed around it; once it is deleted, the next image it was shown among takes its place, or the one
 * before it at the end. A viewer none of whose images are left is closed, so a list that empties and fills again with
 * other images does not reopen it.
 */
export const viewerStart = (opened: Option.Option<OpenedViewer>, images: readonly ViewerImage[]): Option.Option<number> => {
  const ids = Array.map(images, imageKey);

  return Option.flatMap(opened, (viewer) => {
    return Option.flatMap(
      Array.findFirst(fallbackOrder(viewer), (id) => {
        return Array.contains(ids, id);
      }),
      (id) => {
        return Array.findFirstIndex(ids, (candidate) => {
          return candidate === id;
        });
      },
    );
  });
};
