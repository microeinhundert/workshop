import { Array, Option } from 'effect';

import { imageKey, imageState, type ViewerImage } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewerImagesMessage, type LibraryViewerImagesModel, type LibraryViewerImagesProps } from '#src/features/results/ui/library-viewer-images/library-viewer-images-messages.ts';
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

/**
 * The image on screen, if any.
 */
export const shownImage = (props: typeof LibraryViewerImagesProps.Type): Option.Option<ViewerImage> => {
  return Array.get(props.images, props.shown);
};

/**
 * Whether the repeat dialog of the image on screen is open: the Model's repeat is the dialog's of its subject only, so
 * the image on screen changing leaves it closed.
 */
export const isRepeatingShown = (model: LibraryViewerImagesModel, props: typeof LibraryViewerImagesProps.Type) => {
  return Option.exists(shownImage(props), (image) => {
    return actionsOf(model, imageKey(image)).isRepeating;
  });
};

/**
 * The image on screen when it is finished, which is the one that has a star, a download and details.
 */
export const shownReadyImage = (props: typeof LibraryViewerImagesProps.Type) => {
  return Option.filter(shownImage(props), (image) => {
    return imageState(image) === 'ready';
  });
};

/**
 * The position of the image `step` places from the one on screen, none beyond the first and the last image.
 */
export const neighbourOf = (props: typeof LibraryViewerImagesProps.Type, step: -1 | 1) => {
  const index = props.shown + step;

  return Option.as(Array.get(props.images, index), index);
};

/**
 * The keys the open viewer listens for, also while its modal dialog is open: the arrows for the neighbours, F for the
 * favorite of the image, D for its original, I for its details and Delete for its deletion, as the lightbox of the
 * Snapshot Finder answers them.
 */
export const VIEWER_KEYS = [
  {
    key: 'ArrowLeft',
    message: LibraryViewerImagesMessage.RequestedStep({
      step: -1,
    }),
    whileModal: true,
  },
  {
    key: 'ArrowRight',
    message: LibraryViewerImagesMessage.RequestedStep({
      step: 1,
    }),
    whileModal: true,
  },
  {
    key: 'f',
    message: LibraryViewerImagesMessage.ClickedFavorite(),
    whileModal: true,
  },
  {
    key: 'd',
    message: LibraryViewerImagesMessage.RequestedDownload(),
    whileModal: true,
  },
  {
    key: 'i',
    message: LibraryViewerImagesMessage.RequestedToggleDetails(),
    whileModal: true,
  },
  {
    key: 'Delete',
    message: LibraryViewerImagesMessage.ClickedDelete(),
    whileModal: true,
  },
];
