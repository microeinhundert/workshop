import { Schema } from 'effect';

/**
 * Where the save of a draft card stands, the upload of a photo or the choice of a generation mode: nothing chosen yet,
 * a choice being saved, or one that could not be saved, with the reason the user is shown.
 */
export const UploadStatusSchema = Schema.TaggedUnion({
  Failed: {
    message: Schema.String,
  },
  Idle: {},
  Saving: {},
});

/**
 * Where the save of a draft card stands.
 */
export type UploadStatus = typeof UploadStatusSchema.Type;
