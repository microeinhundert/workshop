import { Option } from 'effect';

import type { ChosenMode } from '#src/features/drafts/model/mode-choice.ts';
import type { UploadSlot } from '#src/features/drafts/model/upload-slot.ts';
import { CardSaveSchema, UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';

/**
 * The status of a draft card while it saves the mode the user chose.
 */
export const savingMode = (mode: ChosenMode) => {
  return UploadStatusSchema.cases.Saving.make({
    isSlow: false,
    resultDuringSave: false,
    what: CardSaveSchema.cases.Mode.make({
      mode,
    }),
  });
};

/**
 * The status of a draft card while it uploads a photo for a slot, with the preview read from the chosen file, if any.
 */
export const savingPhoto = (slot: UploadSlot, preview: Option.Option<string> = Option.none()) => {
  return UploadStatusSchema.cases.Saving.make({
    isSlow: false,
    resultDuringSave: false,
    what: CardSaveSchema.cases.Photo.make({
      preview,
      slot,
    }),
  });
};
