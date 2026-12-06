import { Schema } from 'effect';

/**
 * Where the photo upload of a draft card stands: nothing chosen yet, a chosen photo being uploaded and saved, or a
 * photo that could not be saved, with the reason the user is shown.
 */
export const UploadStatusSchema = Schema.TaggedUnion({
  Failed: {
    message: Schema.String,
  },
  Idle: {},
  Saving: {},
});

/**
 * Where the photo upload of a draft card stands.
 */
export type UploadStatus = typeof UploadStatusSchema.Type;
