import { Function, Option, Record, Struct } from 'effect';

import type { LibraryViewerModel, LibraryViewerRepeatModel, LibraryViewerRepeats } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { CLOSED } from '#src/shared/model/confirmation.ts';
import type { GenerationRef, RequestId } from '#src/shared/model/identifiers.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';
import { BUSY, failedFor, IDLE } from '#src/shared/model/mutation-progress.ts';

/**
 * The repeat of an image the viewer never repeated.
 */
const FRESH_REPEAT: LibraryViewerRepeatModel = {
  repeated: Option.none<GenerationRef>(),
  requestId: Option.none(),
  submission: IDLE,
};

/**
 * The repeat of the image `image`: the one the viewer holds of it, else a fresh one.
 */
export const repeatOf = (repeats: LibraryViewerRepeats, image: ImageKey): LibraryViewerRepeatModel => {
  return Option.getOrElse(Record.get(repeats, image), Function.constant(FRESH_REPEAT));
};

/**
 * The Model with the repeat of the image `image` changed by `change`.
 */
const withRepeat = (model: LibraryViewerModel, image: ImageKey, change: (repeat: LibraryViewerRepeatModel) => LibraryViewerRepeatModel): LibraryViewerModel => {
  return Struct.assign(model, {
    repeats: Record.set(model.repeats, image, change(repeatOf(model.repeats, image))),
  });
};

/**
 * The Model with the repeat of the image `image` submitted and in flight.
 */
export const submittedRepeat = (model: LibraryViewerModel, image: ImageKey) => {
  return withRepeat(model, image, (repeat) => {
    return Struct.assign(repeat, {
      submission: BUSY,
    });
  });
};

/**
 * The Model with the request ID `requestId` minted for the repeat of the image `image`, which a retry reuses.
 */
export const mintedRepeat = (model: LibraryViewerModel, image: ImageKey, requestId: RequestId) => {
  return withRepeat(model, image, (repeat) => {
    return Struct.assign(repeat, {
      requestId: Option.some(requestId),
    });
  });
};

/**
 * The Model with the repeat of the image `image` failed for `message`.
 */
export const failedRepeat = (model: LibraryViewerModel, image: ImageKey, message: string) => {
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
export const acceptedRepeat = (model: LibraryViewerModel, image: ImageKey, repeated: GenerationRef) => {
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
export const restoredViewer = (model: LibraryViewerModel): LibraryViewerModel => {
  return {
    ...model,
    deletion: CLOSED,
    repeats: Record.map(model.repeats, (repeat) => {
      return {
        ...repeat,
        submission: IDLE,
      };
    }),
  };
};
