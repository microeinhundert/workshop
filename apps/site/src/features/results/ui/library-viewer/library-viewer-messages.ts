import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the viewer is told: its strip moved to an image or asked to close; the star of the image on screen was pressed,
 * the time of the press was read into the choice it saves and the save ended; the Details sheet asked to open or close
 * and its details asked to repeat the image, whose request ID was minted and whose repeat ended; and the Delete button,
 * the keep and confirm choices of its dialog were pressed and the deletion ended. A result about an image carries its
 * key, so one that ends after the viewer moved on leaves the image on screen alone.
 */
export const LibraryViewerMessage = UiSchema.TaggedEnum({
  ClickedConfirmDelete: {},
  ClickedDelete: {},
  ClickedFavorite: {},
  ClickedKeepImage: {},
  CompletedMintRequestId: {
    generation: GenerationRefSchema,
    requestId: RequestIdSchema,
  },
  CompletedReadPressTime: {
    choice: FavoriteStateSchema,
  },
  FailedDeleteGeneration: {
    message: Schema.String,
  },
  FailedRepeatGeneration: {
    image: ImageKeySchema,
    message: Schema.String,
  },
  FailedSetFavorite: {
    image: ImageKeySchema,
    message: Schema.String,
  },
  RequestedCloseDetails: {},
  RequestedCloseViewer: {},
  RequestedOpenDetails: {},
  RequestedRepeatDetails: {},
  ShowedViewerImage: {
    index: Schema.Int,
  },
  SucceededDeleteGeneration: {},
  SucceededRepeatGeneration: {
    image: ImageKeySchema,
    repeated: GenerationRefSchema,
  },
  SucceededSetFavorite: {},
});

/**
 * What the viewer asks of the page that holds it: to close, or to show the image at another position.
 */
export const LibraryViewerEvents = UiSchema.TaggedEnum({
  RequestedClose: {},
  Showed: {
    index: Schema.Int,
  },
});
