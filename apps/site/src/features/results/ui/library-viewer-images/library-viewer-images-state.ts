import { Option, Schema } from 'effect';

import { type ImageKey, ImageKeySchema } from '#src/features/results/model/viewer-image.ts';

/**
 * What the viewer's images hold of the actions of the image on screen, as long as the page: the image the action state
 * is about (`subject`), and of it the favorite state last chosen until its save is issued, the failure of its last
 * save and whether its Details sheet is open. An image other than the subject starts from no state of its own, so
 * paging to another image shows that image's actions afresh.
 */
export const LibraryViewerImagesModel = Schema.Struct({
  choice: Schema.Option(Schema.Boolean),
  favoriteFailure: Schema.Option(Schema.String),
  isDetailsOpen: Schema.Boolean,
  subject: Schema.Option(ImageKeySchema),
});

/**
 * The Model of the viewer's images, as {@link LibraryViewerImagesModel} reads it.
 */
export type LibraryViewerImagesState = typeof LibraryViewerImagesModel.Type;

/**
 * The action state of an image no action was taken on yet.
 */
export const FRESH_ACTIONS = {
  choice: Option.none<boolean>(),
  favoriteFailure: Option.none<string>(),
  isDetailsOpen: false,
} satisfies Partial<LibraryViewerImagesState>;

/**
 * The Model with `image` the subject of its action state: unchanged when it already is, else with a fresh one.
 */
export const actionsOf = (model: LibraryViewerImagesState, image: ImageKey): LibraryViewerImagesState => {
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
export const isSubject = (model: LibraryViewerImagesState, image: ImageKey) => {
  return Option.contains(model.subject, image);
};

/**
 * What the viewer's images save for Back and forward: the action state without what only an open surface or a
 * pending save held. The star's pending choice and failure go, and the Details sheet reads closed, since the kit's
 * `restore: false` covers its own state but not the `open` the images pass it.
 */
export const restoredViewerImages = (model: LibraryViewerImagesState): LibraryViewerImagesState => {
  return {
    ...model,
    choice: Option.none(),
    favoriteFailure: Option.none(),
    isDetailsOpen: false,
  };
};
