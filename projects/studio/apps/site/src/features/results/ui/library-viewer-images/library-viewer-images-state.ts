import { Option } from 'effect';

import type { LibraryViewerImagesModel } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * The action state of an image no action was taken on yet.
 */
export const FRESH_ACTIONS: Pick<LibraryViewerImagesModel, 'choice' | 'favoriteFailure' | 'isDetailsOpen' | 'isRepeating'> = {
  choice: Option.none<boolean>(),
  favoriteFailure: Option.none<string>(),
  isDetailsOpen: false,
  isRepeating: false,
};

/**
 * The Model with `image` the subject of its action state: unchanged when it already is, else with a fresh one.
 */
export const actionsOf = (model: LibraryViewerImagesModel, image: ImageKey): LibraryViewerImagesModel => {
  if (Option.contains(model.subject, image)) {
    return model;
  }

  return {
    ...FRESH_ACTIONS,
    subject: Option.some(image),
  };
};

/**
 * Whether the action state of the Model is about the image `image`, so a result about it still applies.
 */
export const isSubject = (model: LibraryViewerImagesModel, image: ImageKey) => {
  return Option.contains(model.subject, image);
};

/**
 * What the viewer's images save for Back and forward: the action state without what only an open surface or a
 * pending save held. The star's pending choice and failure go, and the Details sheet and the repeat dialog read
 * closed, since the kit's `restore: false` covers its own state but not the `open` the images pass it.
 */
export const restoredViewerImages = (model: LibraryViewerImagesModel): LibraryViewerImagesModel => {
  return {
    ...model,
    choice: Option.none(),
    favoriteFailure: Option.none(),
    isDetailsOpen: false,
    isRepeating: false,
  };
};
