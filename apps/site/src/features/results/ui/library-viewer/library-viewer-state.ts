import { BUSY, failedFor, IDLE, MutationProgressSchema } from '@studio/ui/lib/mutation-progress.ts';
import { Function, Option, Record, Schema, Struct } from 'effect';

import { type ImageKey, ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { type GenerationRef, GenerationRefSchema, type RequestId, RequestIdSchema } from '#src/shared/model/identifiers.ts';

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
export type LibraryViewerRepeat = typeof LibraryViewerRepeatModel.Type;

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
 * then whether the delete dialog is open, the generation it would delete, kept after it closes so its copy holds while
 * its close plays out, and how the deletion goes.
 */
export const LibraryViewerModel = Schema.Struct({
  deletion: Schema.Option(GenerationRefSchema),
  deletionProgress: MutationProgressSchema,
  isDeleting: Schema.Boolean,
  repeats: LibraryViewerRepeatsSchema,
});

/**
 * The viewer's Model, as {@link LibraryViewerModel} reads it.
 */
export type LibraryViewerState = typeof LibraryViewerModel.Type;

/**
 * The repeat of an image the viewer never repeated.
 */
const FRESH_REPEAT: LibraryViewerRepeat = {
  repeated: Option.none<GenerationRef>(),
  requestId: Option.none(),
  submission: IDLE,
};

/**
 * The repeat of the image `image`: the one the viewer holds of it, else a fresh one.
 */
export const repeatOf = (repeats: LibraryViewerRepeats, image: ImageKey): LibraryViewerRepeat => {
  return Option.getOrElse(Record.get(repeats, image), Function.constant(FRESH_REPEAT));
};

/**
 * The Model with the repeat of the image `image` changed by `change`.
 */
const withRepeat = (model: LibraryViewerState, image: ImageKey, change: (repeat: LibraryViewerRepeat) => LibraryViewerRepeat): LibraryViewerState => {
  return Struct.assign(model, {
    repeats: Record.set(model.repeats, image, change(repeatOf(model.repeats, image))),
  });
};

/**
 * The Model with the repeat of the image `image` submitted and in flight.
 */
export const submittedRepeat = (model: LibraryViewerState, image: ImageKey) => {
  return withRepeat(model, image, (repeat) => {
    return Struct.assign(repeat, {
      submission: BUSY,
    });
  });
};

/**
 * The Model with the request ID `requestId` minted for the repeat of the image `image`, which a retry reuses.
 */
export const mintedRepeat = (model: LibraryViewerState, image: ImageKey, requestId: RequestId) => {
  return withRepeat(model, image, (repeat) => {
    return Struct.assign(repeat, {
      requestId: Option.some(requestId),
    });
  });
};

/**
 * The Model with the repeat of the image `image` failed for `message`.
 */
export const failedRepeat = (model: LibraryViewerState, image: ImageKey, message: string) => {
  return withRepeat(model, image, (repeat) => {
    return Struct.assign(repeat, {
      submission: failedFor(message),
    });
  });
};

/**
 * The Model with the repeat of the image `image` accepted as the generation `repeated`, so the next repeat of the image
 * is a new intent.
 */
export const acceptedRepeat = (model: LibraryViewerState, image: ImageKey, repeated: GenerationRef) => {
  return withRepeat(model, image, () => {
    return {
      repeated: Option.some(repeated),
      requestId: Option.none(),
      submission: IDLE,
    };
  });
};

/**
 * What the viewer saves for Back and forward: its saves without what only a running command or an open surface held.
 * A submission or a deletion in flight is not running after Back, so both read idle, and the request ID of a repeat
 * not yet accepted stays, so a retry still reuses it; the delete dialog reads closed, since the kit's `restore: false`
 * covers its own state but not the `open` the viewer passes it.
 */
export const restoredViewer = (model: LibraryViewerState): LibraryViewerState => {
  return {
    ...model,
    deletionProgress: IDLE,
    isDeleting: false,
    repeats: Record.map(model.repeats, (repeat) => {
      return {
        ...repeat,
        submission: IDLE,
      };
    }),
  };
};
