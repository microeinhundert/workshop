// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { UploadPhoto } from '#src/app/ui/widget-app/widget-app.ts';
import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { ASKING_DRAFT_CARD, ATTACHED_DRAFT_CARD, OUTFIT_SLOT, REFERENCE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * The file inputs of the card's upload controls.
 */
const FILE_INPUT = Locator.attr('type', 'file');

/**
 * What the card says when the host offers no file upload.
 */
const CANNOT_UPLOAD = Locator.text('This ChatGPT app cannot upload files, so photos cannot be added from this card.');

/**
 * The photo the user chooses in a file input.
 */
const PHOTO = new File(['photo'], 'photo.png', {
  type: 'image/png',
});

/**
 * The reason the host gives when it does not save the photo, which ends the upload a test keeps pending.
 */
const NOT_SAVED = WidgetAppMessage.FailedUploadPhoto({
  message: 'Try again.',
});

describe('Widget app scenes, photo upload', () => {
  it.effect('makes the scene and person pictures of a new draft the enabled upload controls of their photos', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ASKING_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene.expect(Locator.text('Upload your scene photo')).toExist().expect(Locator.text('Upload your person photo')).toExist().expect(FILE_INPUT).toHaveCount(2).expect(Locator.attr('disabled')).toBeAbsent().expect(CANNOT_UPLOAD).toBeAbsent();
    });
  });

  it.effect('offers the button of a requested reference photo', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(REFERENCE_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene.expect(Locator.text('Upload the reference photo: Use this outfit')).toExist().expect(FILE_INPUT).toHaveCount(1);
    });
  });

  it.effect('says photos cannot be added from the card, and offers no file input, when the host cannot upload', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ASKING_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result, STUDIO_ORIGIN, false);

      scene.expect(CANNOT_UPLOAD).toExist().expect(FILE_INPUT).toBeAbsent().expect(Locator.text('Upload your scene photo')).toBeAbsent();
    });
  });

  it.effect('offers no upload control for a draft that takes no photo', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ATTACHED_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene.expect(FILE_INPUT).toBeAbsent().expect(CANNOT_UPLOAD).toBeAbsent();
    });
  });

  it.effect('uploads the photo chosen on the person picture to the person slot of the draft', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ASKING_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      const uploading = UploadPhoto.make({
        draftId: ASKING_DRAFT_CARD.id,
        file: PHOTO,
        slot: photoSlot('person'),
      });

      scene
        .change(Locator.attr('aria-label', 'Upload your person photo'), {
          files: [PHOTO],
        })
        .keepPending(uploading)
        .next(uploading, NOT_SAVED)
        .end(uploading);
    });
  });

  it.effect('uploads the photo chosen on the scene picture to the scene slot of the draft', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ASKING_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      const uploading = UploadPhoto.make({
        draftId: ASKING_DRAFT_CARD.id,
        file: PHOTO,
        slot: photoSlot('scene'),
      });

      scene
        .change(Locator.attr('aria-label', 'Upload your scene photo'), {
          files: [PHOTO],
        })
        .keepPending(uploading)
        .next(uploading, NOT_SAVED)
        .end(uploading);
    });
  });

  it.effect('uploads the photo chosen on the button of a requested reference to the reference slot of the draft', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(REFERENCE_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      const uploading = UploadPhoto.make({
        draftId: REFERENCE_DRAFT_CARD.id,
        file: PHOTO,
        slot: OUTFIT_SLOT,
      });

      scene
        .change(FILE_INPUT, {
          files: [PHOTO],
        })
        .keepPending(uploading)
        .next(uploading, NOT_SAVED)
        .end(uploading);
    });
  });
});
