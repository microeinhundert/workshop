import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { CardSaveSchema, isSavingMode, photoSaveIn, resultReceivedDuringSave, savingMode, savingPhoto, UploadStatusSchema, withPhotoPreview } from '#src/features/drafts/model/upload-status.ts';
import { OUTFIT_SLOT } from '#tests/helpers/draft-cards.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';

/**
 * A preview read from a chosen photo.
 */
const PREVIEW = 'data:image/png;base64,cGhvdG8=';

/**
 * The save of the outfit photo once its preview is read, with no tool result noted.
 */
const OUTFIT_PHOTO_WITH_PREVIEW = UploadStatusSchema.cases.Saving.make({
  isSlow: false,
  resultDuringSave: false,
  what: CardSaveSchema.cases.Photo.make({
    preview: Option.some(PREVIEW),
    slot: OUTFIT_SLOT,
  }),
});

/**
 * The save of the Surprise me mode, with a tool result noted or not.
 */
const surpriseMeSaving = (resultDuringSave: boolean) => {
  return UploadStatusSchema.cases.Saving.make({
    isSlow: false,
    resultDuringSave,
    what: CardSaveSchema.cases.Mode.make({
      mode: SURPRISE_ME_MODE,
    }),
  });
};

describe('Upload status', () => {
  it('finds the save of the photo uploading for a slot', () => {
    assert.deepStrictEqual(
      photoSaveIn(savingPhoto(OUTFIT_SLOT), OUTFIT_SLOT),
      Option.some(
        CardSaveSchema.cases.Photo.make({
          preview: Option.none(),
          slot: OUTFIT_SLOT,
        }),
      ),
    );
  });

  it('finds no save of a photo for another slot, for a mode or while the card saves nothing', () => {
    assert.isTrue(Option.isNone(photoSaveIn(savingPhoto(photoSlot('scene')), photoSlot('person'))));
    assert.isTrue(Option.isNone(photoSaveIn(savingMode(SURPRISE_ME_MODE), photoSlot('person'))));
    assert.isTrue(Option.isNone(photoSaveIn(UploadStatusSchema.cases.Idle.make({}), photoSlot('person'))));
  });

  it('knows the mode being saved', () => {
    assert.isTrue(isSavingMode(savingMode(SURPRISE_ME_MODE), 'surprise_me'));
    assert.isFalse(isSavingMode(savingMode(SURPRISE_ME_MODE), 'walk_through'));
    assert.isFalse(isSavingMode(savingPhoto(OUTFIT_SLOT), 'surprise_me'));
  });

  it('adds the preview read from the chosen photo to the save of that photo', () => {
    assert.deepStrictEqual(withPhotoPreview(savingPhoto(OUTFIT_SLOT), PREVIEW), OUTFIT_PHOTO_WITH_PREVIEW);
  });

  it('notes a tool result that arrived while a save is under way', () => {
    assert.deepStrictEqual(resultReceivedDuringSave(savingMode(SURPRISE_ME_MODE)), surpriseMeSaving(true));
  });

  it('starts a save of a photo without a tool result noted', () => {
    assert.deepStrictEqual(
      savingPhoto(OUTFIT_SLOT),
      UploadStatusSchema.cases.Saving.make({
        isSlow: false,
        resultDuringSave: false,
        what: CardSaveSchema.cases.Photo.make({
          preview: Option.none(),
          slot: OUTFIT_SLOT,
        }),
      }),
    );
  });

  it('starts a save of a mode without a tool result noted', () => {
    assert.deepStrictEqual(savingMode(SURPRISE_ME_MODE), surpriseMeSaving(false));
  });

  it('keeps the note of a tool result while the preview of the photo arrives', () => {
    assert.deepStrictEqual(withPhotoPreview(resultReceivedDuringSave(savingPhoto(OUTFIT_SLOT)), PREVIEW), {
      ...OUTFIT_PHOTO_WITH_PREVIEW,
      resultDuringSave: true,
    });
  });

  it('notes no tool result for a status that saves nothing', () => {
    const idle = UploadStatusSchema.cases.Idle.make({});

    assert.deepStrictEqual(resultReceivedDuringSave(idle), idle);
  });

  it('leaves a status that saves no photo as it is when a preview arrives', () => {
    const failed = UploadStatusSchema.cases.Failed.make({
      message: 'Try again.',
    });

    assert.deepStrictEqual(withPhotoPreview(failed, PREVIEW), failed);
    assert.deepStrictEqual(withPhotoPreview(savingMode(SURPRISE_ME_MODE), PREVIEW), savingMode(SURPRISE_ME_MODE));
  });
});
