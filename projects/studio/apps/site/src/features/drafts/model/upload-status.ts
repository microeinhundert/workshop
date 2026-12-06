import { Schema } from 'effect';

/**
 * What a draft card saves: a photo the user uploaded, or the generation mode the user chose.
 */
export const CardSaveSchema = Schema.Literals(['mode', 'photo']);

/**
 * Where the save of a draft card stands, the upload of a photo or the choice of a generation mode: nothing chosen yet,
 * a choice being saved, with what it is, or one that could not be saved, with the reason the user is shown.
 */
export const UploadStatusSchema = Schema.TaggedUnion({
  Failed: {
    message: Schema.String,
  },
  Idle: {},
  Saving: {
    what: CardSaveSchema,
  },
});

/**
 * Where the save of a draft card stands.
 */
export type UploadStatus = typeof UploadStatusSchema.Type;
