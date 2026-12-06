import { Option, Schema, String } from 'effect';

import { ReferenceKeySchema } from '#src/features/drafts/model/reference-images.ts';
import { UploadStageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { STAGE_TITLES } from '#src/features/drafts/model/stage-title.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';

/**
 * A photo a draft card takes from the user: the scene or the person, each uploaded through its own picture, or a named
 * reference the model asked for by its key and purpose, uploaded through the card's button. The card attaches the
 * chosen photo in that slot.
 */
export const UploadSlotSchema = Schema.TaggedUnion({
  Photo: {
    role: UploadStageIdSchema,
  },
  Reference: {
    purpose: Schema.String,
    referenceKey: ReferenceKeySchema,
  },
});

/**
 * The photo a draft card asks the user to upload.
 */
export type UploadSlot = typeof UploadSlotSchema.Type;

/**
 * The slot of the photo of a role: the scene or the person, which its picture on the card takes.
 */
export const photoSlot = (role: typeof UploadStageIdSchema.Type): UploadSlot => {
  return UploadSlotSchema.cases.Photo.make({
    role,
  });
};

/**
 * The slot of the named reference a request asks the user to upload, under its key and for its purpose.
 */
export const requestedReferenceSlot = ({ purpose, referenceKey }: Omit<typeof UploadSlotSchema.cases.Reference.Type, '_tag'>): Option.Option<UploadSlot> => {
  return Option.some(
    UploadSlotSchema.cases.Reference.make({
      purpose,
      referenceKey,
    }),
  );
};

/**
 * What the upload control of a slot asks for, in the words of its button or its empty picture.
 */
export const uploadSlotLabel = (slot: UploadSlot) => {
  return UploadSlotSchema.match(slot, {
    Photo: ({ role }) => {
      return `Upload your ${String.toLowerCase(STAGE_TITLES.get(role))}`;
    },
    Reference: ({ purpose }) => {
      return `Upload the reference photo: ${purpose}`;
    },
  });
};

/**
 * The fields that name a slot in the message that a photo was saved: its role and, for a reference, its key.
 */
const slotFields = (slot: UploadSlot) => {
  return UploadSlotSchema.match(slot, {
    Photo: ({ role }) => {
      return `role=${role}`;
    },
    Reference: ({ referenceKey }) => {
      return `role=reference; referenceKey=${referenceKey}`;
    },
  });
};

/**
 * The message the draft card adds to the conversation once it saved a photo in a slot, in the form the plugin's
 * skill reads its `FLUX ui:` callbacks: the model verifies the save and carries on.
 */
export const photoSavedMessage = (draftId: DraftId, slot: UploadSlot) => {
  return `FLUX ui: action=photo_saved; draft=${draftId}; ${slotFields(slot)}`;
};
