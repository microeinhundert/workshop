import { Option, Schema } from 'effect';

import { GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';
import { type UploadSlot, UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';

/**
 * What a draft card saves: the generation mode the user chose, or a photo the user chose for a slot, with its preview
 * once the widget has read it from the chosen file, so the card shows the photo while it uploads.
 */
export const CardSaveSchema = Schema.TaggedUnion({
  Mode: {
    mode: GenerationModeAnswerSchema,
  },
  Photo: {
    preview: Schema.Option(Schema.String),
    slot: UploadSlotSchema,
  },
});

/**
 * Where the save of a draft card stands, the upload of a photo or the choice of a generation mode: nothing chosen yet,
 * a choice being saved, with what it is, whether the save has taken longer than the card waits quietly (`isSlow`) and
 * whether the host sent a tool result while it runs (`resultDuringSave`), or one that could not be saved, with the
 * reason the user is shown.
 */
export const UploadStatusSchema = Schema.TaggedUnion({
  Failed: {
    message: Schema.String,
  },
  Idle: {},
  Saving: {
    isSlow: Schema.Boolean,
    resultDuringSave: Schema.Boolean,
    what: CardSaveSchema,
  },
});

/**
 * Where the save of a draft card stands.
 */
export type UploadStatus = typeof UploadStatusSchema.Type;

/**
 * The save of a photo, as the card draws it while it uploads.
 */
export type PhotoSave = typeof CardSaveSchema.cases.Photo.Type;

/**
 * Whether two slots are the same slot.
 */
const isSameSlot = Schema.toEquivalence(UploadSlotSchema);

/**
 * The save of the photo the card uploads; none while the card saves no photo.
 */
const photoSaveOf = (upload: UploadStatus): Option.Option<PhotoSave> => {
  if (!UploadStatusSchema.guards.Saving(upload) || !CardSaveSchema.guards.Photo(upload.what)) {
    return Option.none();
  }

  return Option.some(upload.what);
};

/**
 * The save of the photo the card uploads for a slot; none while the card saves no photo, or one for another slot.
 */
export const photoSaveIn = (upload: UploadStatus, slot: UploadSlot) => {
  return Option.filter(photoSaveOf(upload), (save) => {
    return isSameSlot(save.slot, slot);
  });
};

/**
 * Whether the card saves the generation mode of an id, the one the user pressed.
 */
export const isSavingMode = (upload: UploadStatus, modeId: typeof GenerationModeAnswerSchema.Type.id) => {
  if (!UploadStatusSchema.guards.Saving(upload) || !CardSaveSchema.guards.Mode(upload.what)) {
    return false;
  }

  return upload.what.mode.id === modeId;
};

/**
 * The save of a photo with the preview the widget read from the chosen file; any other status stays as it is, since the
 * save the preview was read for has ended.
 */
export const withPhotoPreview = (upload: UploadStatus, preview: string): UploadStatus => {
  if (!UploadStatusSchema.guards.Saving(upload) || !CardSaveSchema.guards.Photo(upload.what)) {
    return upload;
  }

  return UploadStatusSchema.cases.Saving.make({
    isSlow: upload.isSlow,
    resultDuringSave: upload.resultDuringSave,
    what: CardSaveSchema.cases.Photo.make({
      preview: Option.some(preview),
      slot: upload.what.slot,
    }),
  });
};

/**
 * The status once a save has taken longer than the card waits quietly: a save under way is slow, any other status
 * stays as it is, since the save the notice was for has ended.
 */
export const slowedSave = (upload: UploadStatus): UploadStatus => {
  if (!UploadStatusSchema.guards.Saving(upload)) {
    return upload;
  }

  return UploadStatusSchema.cases.Saving.make({
    isSlow: true,
    resultDuringSave: upload.resultDuringSave,
    what: upload.what,
  });
};

/**
 * The status once the host sent a tool result: a save under way notes it, any other status stays as it is.
 */
export const resultReceivedDuringSave = (upload: UploadStatus): UploadStatus => {
  if (!UploadStatusSchema.guards.Saving(upload)) {
    return upload;
  }

  return UploadStatusSchema.cases.Saving.make({
    isSlow: upload.isSlow,
    resultDuringSave: true,
    what: upload.what,
  });
};

/**
 * The status of a save of the generation mode the user chose, which has not yet taken longer than the card waits
 * quietly.
 */
export const savingMode = (mode: typeof GenerationModeAnswerSchema.Type): UploadStatus => {
  return UploadStatusSchema.cases.Saving.make({
    isSlow: false,
    resultDuringSave: false,
    what: CardSaveSchema.cases.Mode.make({
      mode,
    }),
  });
};

/**
 * The status of a save of the photo the user chose for a slot, before its preview is read.
 */
export const savingPhoto = (slot: UploadSlot): UploadStatus => {
  return UploadStatusSchema.cases.Saving.make({
    isSlow: false,
    resultDuringSave: false,
    what: CardSaveSchema.cases.Photo.make({
      preview: Option.some('x'),
      slot,
    }),
  });
};

/**
 * The status of a save that could not be saved, with the reason the user is shown.
 */
export const failedSave = (message: string): UploadStatus => {
  return UploadStatusSchema.cases.Failed.make({
    message,
  });
};
