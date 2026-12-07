import { UiSchema } from '@effect/ui';
import { Schema, Struct } from 'effect';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { LibraryViewerModel, LibraryViewerProps } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';

/**
 * What the viewer's images are told: their strip moved to an image, asked to close or finished closing; the next or the
 * previous image, the download of the image on screen and its Details sheet were asked for by a key; the star of the
 * image on screen was pressed, the time of the press was read into the choice it saves and the save ended; the Details
 * sheet asked to open or close; the Repeat button of its details or the Try again button of a failed image asked to
 * repeat the image, which the confirm choice of the repeat dialog confirmed and its keep choice or Escape kept; and the
 * Delete button and the confirm choice of its dialog were pressed, and the image was kept, by the dialog's keep choice
 * or Escape. A favorite's result carries the key of its image, so one that ends after the viewer moved on leaves the
 * image on screen alone.
 */
export const LibraryViewerImagesMessage = UiSchema.TaggedEnum({
  ClickedConfirmDelete: {},
  ClickedConfirmRepeat: {},
  ClickedDelete: {},
  ClickedFavorite: {},
  ClosedViewer: {},
  CompletedReadPressTime: {
    choice: FavoriteStateSchema,
  },
  FailedSetFavorite: {
    image: ImageKeySchema,
    message: Schema.String,
  },
  KeptImage: {},
  KeptRepeat: {},
  RequestedCloseDetails: {},
  RequestedCloseViewer: {},
  RequestedDownload: {},
  RequestedOpenDetails: {},
  RequestedRepeatDetails: {},
  RequestedStep: {
    step: Schema.Literals([-1, 1]),
  },
  RequestedToggleDetails: {},
  ShowedViewerImage: {
    index: Schema.Int,
  },
  SucceededSetFavorite: {},
});

/**
 * What the viewer's images tell the viewer, which owns the saves that outlive them: that they closed, to close or show another image,
 * to repeat an image, and to delete one, keep it or confirm its deletion.
 */
export const LibraryViewerImagesEvents = UiSchema.TaggedEnum({
  Closed: {},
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
 * save, whether its Details sheet is open and whether its repeat awaits confirmation. An image other than the subject starts from no state of its own, so
 * paging to another image shows that image's actions afresh.
 */
export const LibraryViewerImagesModel = Schema.Struct({
  choice: Schema.Option(Schema.Boolean),
  favoriteFailure: Schema.Option(Schema.String),
  isDetailsOpen: Schema.Boolean,
  isRepeating: Schema.Boolean,
  subject: Schema.Option(ImageKeySchema),
});

/**
 * The Model of the viewer's images, as {@link LibraryViewerImagesModel} reads it.
 */
export type LibraryViewerImagesModel = typeof LibraryViewerImagesModel.Type;

/**
 * Props of the viewer's images: the viewer's own props, then the saves the viewer owns, which outlive the images'
 * controls: the repeat of every image repeated and the delete dialog's state.
 */
export const LibraryViewerImagesProps = Schema.Struct(Struct.assign(LibraryViewerProps.fields, LibraryViewerModel.fields));
