import { UiSchema } from '@effect/ui';
import { Schema, Struct } from 'effect';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { LibraryViewerModel, LibraryViewerProps } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the viewer's images are told: their strip moved to an image or asked to close; the star of the image on screen
 * was pressed, the time of the press was read into the choice it saves and the save ended; the Details sheet asked to
 * open or close and its details asked to repeat the image; and the Delete button and the confirm choice of its dialog
 * were pressed, and the image was kept, by the dialog's keep choice or Escape. A favorite's result carries the key of
 * its image, so one that ends after the viewer moved on leaves the image on screen alone.
 */
export const LibraryViewerImagesMessage = UiSchema.TaggedEnum({
  ClickedConfirmDelete: {},
  ClickedDelete: {},
  ClickedFavorite: {},
  CompletedReadPressTime: {
    choice: FavoriteStateSchema,
  },
  FailedSetFavorite: {
    image: ImageKeySchema,
    message: Schema.String,
  },
  KeptImage: {},
  RequestedCloseDetails: {},
  RequestedCloseViewer: {},
  RequestedOpenDetails: {},
  RequestedRepeatDetails: {},
  ShowedViewerImage: {
    index: Schema.Int,
  },
  SucceededSetFavorite: {},
});

/**
 * What the viewer's images ask of the viewer, which owns the saves that outlive them: to close or show another image,
 * to repeat an image, and to delete one, keep it or confirm its deletion.
 */
export const LibraryViewerImagesEvents = UiSchema.TaggedEnum({
  ConfirmedDelete: {},
  KeptImage: {},
  RequestedClose: {},
  RequestedDelete: {
    generation: GenerationRefSchema,
  },
  RequestedRepeat: {
    generation: GenerationRefSchema,
  },
  Showed: {
    index: Schema.Int,
  },
});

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
 * Props of the viewer's images: the viewer's own props, then the saves the viewer owns, which outlive the images'
 * controls: the repeat of every image repeated and the delete dialog's state.
 */
export const LibraryViewerImagesProps = Schema.Struct(Struct.assign(LibraryViewerProps.fields, LibraryViewerModel.fields));
