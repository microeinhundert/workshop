import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What the viewer is told: its images asked to close the viewer or showed another image; they asked to repeat an
 * image, whose request ID was minted and whose repeat ended; and they asked to delete an image, kept it or confirmed
 * its deletion, and the deletion ended, emptying the image's group or not. A repeat's result carries the key of the image repeated, so it reaches that
 * image whichever image is on screen.
 */
export const LibraryViewerMessage = UiSchema.TaggedEnum({
  CompletedMintRequestId: {
    generation: GenerationRefSchema,
    requestId: RequestIdSchema,
  },
  ConfirmedDeleteImages: {},
  FailedDeleteGeneration: {
    message: Schema.String,
  },
  FailedRepeatGeneration: {
    image: ImageKeySchema,
    message: Schema.String,
  },
  KeptImageImages: {},
  RequestedCloseImages: {},
  RequestedDeleteImages: {
    generation: GenerationRefSchema,
  },
  RequestedRepeatImages: {
    generation: GenerationRefSchema,
  },
  ShowedImages: {
    index: Schema.Int,
  },
  SucceededDeleteGeneration: {
    emptiedGroup: Schema.Boolean,
  },
  SucceededRepeatGeneration: {
    image: ImageKeySchema,
    repeated: GenerationRefSchema,
  },
});

/**
 * What the viewer tells the page that holds it: an image was deleted, emptying its group or not; and what it asks of
 * it: to close, or to show the image at another position.
 */
export const LibraryViewerEvents = UiSchema.TaggedEnum({
  DeletedImage: {
    emptiedGroup: Schema.Boolean,
  },
  RequestedClose: {},
  Showed: {
    index: Schema.Int,
  },
});
