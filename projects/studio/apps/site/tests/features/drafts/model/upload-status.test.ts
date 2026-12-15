import { assert, describe, it } from '@effect/vitest';
import { Option, Predicate } from 'effect';

import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { isSavingMode, photoSaveIn, resultReceivedDuringSave, savingMode as savingModeStatus, savingPhoto as savingPhotoStatus, UploadStatusSchema, withPhotoPreview } from '#src/features/drafts/model/upload-status.ts';
import { savingMode, savingPhoto } from '#tests/helpers/card-saves.ts';
import { OUTFIT_SLOT } from '#tests/helpers/draft-cards.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';

/**
 * A preview read from a chosen photo.
 */
const PREVIEW = 'data:image/png;base64,cGhvdG8=';

describe('Upload status', () => {
  it('finds the save of the photo uploading for a slot', () => {
    assert.deepStrictEqual(photoSaveIn(savingPhoto(OUTFIT_SLOT), OUTFIT_SLOT), Option.some(savingPhoto(OUTFIT_SLOT).what));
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
    assert.deepStrictEqual(withPhotoPreview(savingPhoto(OUTFIT_SLOT), PREVIEW), savingPhoto(OUTFIT_SLOT, Option.some(PREVIEW)));
  });

  it('notes a tool result that arrived while a save is under way', () => {
    assert.deepStrictEqual(resultReceivedDuringSave(savingMode(SURPRISE_ME_MODE)), {
      ...savingMode(SURPRISE_ME_MODE),
      resultDuringSave: true,
    });
  });

  it('starts every save without a tool result noted', () => {
    const photoStatus = savingPhotoStatus(OUTFIT_SLOT);
    const modeStatus = savingModeStatus(SURPRISE_ME_MODE);

    assert.isTrue(Predicate.isTagged(photoStatus, 'Saving') && !photoStatus.resultDuringSave);
    assert.isTrue(Predicate.isTagged(modeStatus, 'Saving') && !modeStatus.resultDuringSave);
  });

  it('keeps the note of a tool result while the preview of the photo arrives', () => {
    assert.deepStrictEqual(withPhotoPreview(resultReceivedDuringSave(savingPhoto(OUTFIT_SLOT)), PREVIEW), {
      ...savingPhoto(OUTFIT_SLOT, Option.some(PREVIEW)),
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
