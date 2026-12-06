import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { UploadPhoto, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { ASKING_DRAFT_CARD, EMPTY_DRAFT_CARD, SCENE_SLOT, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { receivedToolResult, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

/**
 * The photo the user chose.
 */
const PHOTO = new File(['photo'], 'photo.png', {
  type: 'image/png',
});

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

  it.effect('shows the chosen photo saving and uploads it to the slot its draft card asks for, then shows the reason when the command answers a failure', () => {
    return Effect.gen(function* () {
      const { story } = yield* storyShowing(ASKING_DRAFT_CARD);

      const sent = story.send(
        WidgetAppMessage.ChoseUploadFiles({
          files: [PHOTO],
        }),
      );

      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Saving.make({}));

      sent.resolve(
        UploadPhoto.make({
          draftId: ASKING_DRAFT_CARD.id,
          file: PHOTO,
          slot: SCENE_SLOT,
        }),
        WidgetAppMessage.FailedUploadPhoto({
          message: 'Try again.',
        }),
      );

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
        }),
      );

      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
    });
  });

  it.effect('does nothing when the card of the draft asks for no photo', () => {
    return Effect.gen(function* () {
      const { story } = yield* storyShowing(EMPTY_DRAFT_CARD);

      story.send(
        WidgetAppMessage.ChoseUploadFiles({
          files: [PHOTO],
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

      assert.deepStrictEqual(story.model.result, Option.some(saved));
      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
    });
  });
});
