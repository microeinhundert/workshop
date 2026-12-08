import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ImageKeysSchema } from '#src/shared/model/image-key.ts';

/**
 * The generations of the images selected that the listing still holds: the props of the library's selection, which its
 * downloads and its deletion address as the arguments of their commands.
 */
export const SelectedGenerationsSchema = Schema.Struct({
  generations: Schema.Array(GenerationRefSchema),
});

/**
 * What the selection holds: whether the delete dialog is open, whether a download or a deletion is in flight, and what
 * the last of them could not do, as a notice, none while all went well.
 */
export const LibrarySelectionModel = Schema.Struct({
  isBusy: Schema.Boolean,
  isDeleting: Schema.Boolean,
  notice: Schema.Option(Schema.String),
});

/**
 * What happens in the selection: the person asked to download the images or to delete them, kept them instead of
 * deleting, confirmed the deletion or is done, and the download or the deletion completed, with the images it could not
 * save or delete (and those it deleted).
 */
export const LibrarySelectionMessage = UiSchema.TaggedEnum({
  ClickedDelete: {},
  ClickedDone: {},
  ClickedDownload: {},
  CompletedDeleteImages: {
    deleted: ImageKeysSchema,
    failed: ImageKeysSchema,
  },
  CompletedDownloadImages: {
    failed: ImageKeysSchema,
  },
  ConfirmedDelete: {},
  KeptImages: {},
});

/**
 * What the selection tells the page that holds it: that a download or a deletion started or ended, which the page
 * must not cut off by unmounting the selection, that a deletion ended with the images it deleted (the others stay
 * selected), and that the person ended selecting.
 */
export const LibrarySelectionEvents = UiSchema.TaggedEnum({
  ChangedBusy: {
    isBusy: Schema.Boolean,
  },
  Deleted: {
    deleted: ImageKeysSchema,
  },
  Ended: {},
});
