import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { UploadPhoto, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { savingPhoto } from '#tests/helpers/card-saves.ts';
import { ASKING_DRAFT_CARD, EMPTY_DRAFT_CARD, OUTFIT_SLOT, REFERENCE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { cardSummary } from '#tests/helpers/widget-card-summary.ts';
import { receivedToolResult, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

/**
 * The photo the user chose.
 */
const PHOTO = new File(['photo'], 'photo.png', {
  type: 'image/png',
});

/**
 * The preview the widget reads from the chosen photo.
 */
const PREVIEW = 'data:image/png;base64,cGhvdG8=';

/**
 * The widget as a story, before any tool result arrives.
 */
const widgetStory = Story.make(WidgetApp, {
  canUpload: true,
  origin: 'https://studio.example.org',
});

/**
 * The widget as a story once the host sent the card of a draft with the given tool result.
 */
const storyShowing = Effect.fnUntraced(function* (card: typeof ASKING_DRAFT_CARD) {
  const story = yield* widgetStory;
  const result = yield* toolResultOf(card);

  story.subscription(TOOL_RESULTS, receivedToolResult(result));

  return {
    result,
    story,
  };
});

describe('Widget app story, photo upload', () => {
  it.effect('starts with no upload under way', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;

      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
    });
  });

  it.effect('shows the photo chosen on the person picture saving and uploads it to the person slot though no scene is attached, then shows the reason when the command answers a failure', () => {
    return Effect.gen(function* () {
      const { story } = yield* storyShowing(ASKING_DRAFT_CARD);

      const sent = story.send(
        WidgetAppMessage.ChoseUploadFiles({
          files: [PHOTO],
          slot: photoSlot('person'),
        }),
      );

      assert.deepStrictEqual(story.model.upload, savingPhoto(photoSlot('person')));

      const uploading = UploadPhoto.make({
        draftId: ASKING_DRAFT_CARD.id,
        file: PHOTO,
        slot: photoSlot('person'),
      });

      sent
        .next(
          uploading,
          WidgetAppMessage.FailedUploadPhoto({
            message: 'Try again.',
          }),
        )
        .end(uploading);

      assert.deepStrictEqual(
        story.model.upload,
        UploadStatusSchema.cases.Failed.make({
          message: 'Try again.',
        }),
      );
    });
  });

  it.effect('uploads a photo chosen for the requested reference to the reference slot', () => {
    return Effect.gen(function* () {
      const { story } = yield* storyShowing(REFERENCE_DRAFT_CARD);

      const sent = story.send(
        WidgetAppMessage.ChoseUploadFiles({
          files: [PHOTO],
          slot: OUTFIT_SLOT,
        }),
      );

      const uploading = UploadPhoto.make({
        draftId: REFERENCE_DRAFT_CARD.id,
        file: PHOTO,
        slot: OUTFIT_SLOT,
      });

      sent
        .next(
          uploading,
          WidgetAppMessage.FailedUploadPhoto({
            message: 'Try again.',
          }),
        )
        .end(uploading);

      assert.deepStrictEqual(
        story.model.upload,
        UploadStatusSchema.cases.Failed.make({
          message: 'Try again.',
        }),
      );
    });
  });

  it.effect('does nothing when no file was chosen', () => {
    return Effect.gen(function* () {
      const { story } = yield* storyShowing(ASKING_DRAFT_CARD);

      story.send(
        WidgetAppMessage.ChoseUploadFiles({
          files: [],
          slot: photoSlot('scene'),
        }),
      );

      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
    });
  });

  it.effect('does nothing while the widget shows no draft card', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;

      story.send(
        WidgetAppMessage.ChoseUploadFiles({
          files: [PHOTO],
          slot: photoSlot('scene'),
        }),
      );

      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
    });
  });

  it.effect('shows the reason a photo was not saved', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;

      story.send(
        WidgetAppMessage.FailedUploadPhoto({
          message: 'The photo is not a PNG.',
        }),
      );

      assert.deepStrictEqual(
        story.model.upload,
        UploadStatusSchema.cases.Failed.make({
          message: 'The photo is not a PNG.',
        }),
      );
    });
  });

  it.effect('holds the saved draft and ends the upload once the photo is saved', () => {
    return Effect.gen(function* () {
      const { story } = yield* storyShowing(ASKING_DRAFT_CARD);
      const saved = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story.send(
        WidgetAppMessage.FailedUploadPhoto({
          message: 'Try again.',
        }),
      );
      story.send(
        WidgetAppMessage.SucceededUploadPhoto({
          result: saved,
        }),
      );

      assert.deepStrictEqual(
        cardSummary(story.model.card),
        Option.some({
          draftId: EMPTY_DRAFT_CARD.id,
          tag: 'DraftCard',
        }),
      );
      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
    });
  });

  it.effect('shows the preview read from the chosen photo while the photo uploads, until the upload answers', () => {
    return Effect.gen(function* () {
      const { story } = yield* storyShowing(ASKING_DRAFT_CARD);

      const uploading = UploadPhoto.make({
        draftId: ASKING_DRAFT_CARD.id,
        file: PHOTO,
        slot: photoSlot('scene'),
      });

      const sent = story
        .send(
          WidgetAppMessage.ChoseUploadFiles({
            files: [PHOTO],
            slot: photoSlot('scene'),
          }),
        )
        .next(
          uploading,
          WidgetAppMessage.LoadedPhotoPreview({
            preview: PREVIEW,
          }),
        );

      assert.deepStrictEqual(story.model.upload, savingPhoto(photoSlot('scene'), Option.some(PREVIEW)));

      sent
        .next(
          uploading,
          WidgetAppMessage.FailedUploadPhoto({
            message: 'Try again.',
          }),
        )
        .end(uploading);

      assert.deepStrictEqual(
        story.model.upload,
        UploadStatusSchema.cases.Failed.make({
          message: 'Try again.',
        }),
      );
    });
  });

  it.effect('leaves the card as it is when a preview arrives after the upload answered', () => {
    return Effect.gen(function* () {
      const { story } = yield* storyShowing(ASKING_DRAFT_CARD);
      const saved = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story.send(
        WidgetAppMessage.SucceededUploadPhoto({
          result: saved,
        }),
      );
      story.send(
        WidgetAppMessage.LoadedPhotoPreview({
          preview: PREVIEW,
        }),
      );

      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
    });
  });
});
