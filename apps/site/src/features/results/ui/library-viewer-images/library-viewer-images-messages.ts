import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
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
