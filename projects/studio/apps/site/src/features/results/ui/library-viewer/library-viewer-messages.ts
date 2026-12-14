import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ViewerImageSchema } from '#src/features/results/model/viewer-image.ts';
import { ConfirmationSchema } from '#src/shared/model/confirmation.ts';
import { GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { MutationProgressSchema } from '#src/shared/model/mutation-progress.ts';

/**
 * What the viewer is told: its images asked to close the viewer, finished closing it or showed another image; they
 * asked to repeat an image, whose request ID was minted and whose repeat ended; and they asked to delete an image, kept
 * it or confirmed its deletion, and the deletion ended, emptying the image's group or not. A repeat's result carries
 * the key of the image repeated, so it reaches that image whichever image is on screen.
 */
export const LibraryViewerMessage = UiSchema.TaggedEnum({
  ClosedImages: {},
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
 * it: that it finished closing, to close, or to show the image at another position.
 */
export const LibraryViewerEvents = UiSchema.TaggedEnum({
  Closed: {},
  DeletedImage: {
    emptiedGroup: Schema.Boolean,
  },
  RequestedClose: {},
  Showed: {
    index: Schema.Int,
  },
});

/**
 * The repeat of one image: the generation it submitted, the request ID of a repeat not yet accepted, which a retry
 * reuses, and how its submission goes.
 */
export const LibraryViewerRepeatModel = Schema.Struct({
  repeated: Schema.Option(GenerationRefSchema),
  requestId: Schema.Option(RequestIdSchema),
  submission: MutationProgressSchema,
});

/**
 * The repeat of one image, as {@link LibraryViewerRepeatModel} reads it.
 */
export type LibraryViewerRepeatModel = typeof LibraryViewerRepeatModel.Type;

/**
 * The repeat of every image the viewer repeated, by its key.
 */
export const LibraryViewerRepeatsSchema = Schema.Record(ImageKeySchema, LibraryViewerRepeatModel);

/**
 * The repeats of the viewer's images, as {@link LibraryViewerRepeatsSchema} reads them.
 */
export type LibraryViewerRepeats = typeof LibraryViewerRepeatsSchema.Type;

/**
 * What the viewer holds of its images' saves, as long as the page: the repeat of every image it repeated, kept by the
 * image's key so a repeat in flight stays busy whichever image is on screen and its answer reaches its own image;
 * then where the delete dialog and the deletion it confirms stand (`deletion`), and the generation the dialog was last
 * opened on (`deletionTarget`), kept after it closes so its copy holds while its close plays out; it changes only when
 * the dialog is asked for with no deletion in flight.
 */
export const LibraryViewerModel = Schema.Struct({
  deletion: ConfirmationSchema,
  deletionTarget: Schema.Option(GenerationRefSchema),
  repeats: LibraryViewerRepeatsSchema,
});

/**
 * The viewer's Model, as {@link LibraryViewerModel} reads it.
 */
export type LibraryViewerModel = typeof LibraryViewerModel.Type;

/**
 * Props of the viewer: the address its back link leads to when it is the page itself, as on a result's page, where
 * a viewer without one opens as a dialog over its grid; the images it shows, whether they are the placeholders of a
 * listing still loading or the page held while another loads, the position of the image on screen and whether it is
 * open.
 */
export const LibraryViewerProps = Schema.Struct({
  back: Schema.optionalKey(Schema.String),
  images: Schema.Array(ViewerImageSchema),
  isPlaceholder: Schema.Boolean,
  isWaiting: Schema.Boolean,
  open: Schema.Boolean,
  shown: Schema.Int,
});
