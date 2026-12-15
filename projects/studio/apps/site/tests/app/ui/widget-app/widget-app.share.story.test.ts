import { Component } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { ChooseMode, ShareThumbnails, UploadPhoto, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD, MODE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';
import { cardSummary } from '#tests/helpers/widget-card-summary.ts';
import { receivedToolResult, shareOf, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

/**
 * The photo the user chose.
 */
const PHOTO = new File(['photo'], 'photo.png', {
  type: 'image/png',
});

/**
 * The answer of a save the Studio refused.
 */
const SAVE_FAILED = WidgetAppMessage.FailedUploadPhoto({
  message: 'Try again.',
});

/**
 * The message that the user chose Surprise me on the card.
 */
const CHOSE_MODE = WidgetAppMessage.ChoseMode({
  mode: SURPRISE_ME_MODE,
});

/**
 * The save of that mode to the draft of the card that offers the modes.
 */
const SAVING_MODE = ChooseMode.make({
  draftId: MODE_DRAFT_CARD.id,
  mode: SURPRISE_ME_MODE,
});

/**
 * The widget as a story, before any tool result arrives.
 */
const widgetStory = Story.make(WidgetApp, {
  canUpload: true,
  origin: 'https://studio.example.org',
});

describe('Widget app story, sharing thumbnails with the model', () => {
  it.effect('shares the thumbnails of a draft card that carries some', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const result = yield* toolResultOf(ATTACHED_DRAFT_CARD);

      story.subscription(TOOL_RESULTS, receivedToolResult(result)).resolve(
        ShareThumbnails.make({
          draftId: ATTACHED_DRAFT_CARD.id,
          thumbnails: ATTACHED_DRAFT_CARD.thumbnails,
        }),
        Component.noop,
      );

      assert.deepStrictEqual(
        cardSummary(story.model.card),
        Option.some({
          draftId: ATTACHED_DRAFT_CARD.id,
          tag: 'DraftCard',
        }),
      );
    });
  });

  it.effect('shares nothing of a draft card that has no thumbnails', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const result = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story.subscription(TOOL_RESULTS, receivedToolResult(result));

      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect('runs one share of the card when the save of a mode, which ended the share under way, fails', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const result = yield* toolResultOf(MODE_DRAFT_CARD);

      const failed = story.subscription(TOOL_RESULTS, receivedToolResult(result)).send(CHOSE_MODE).resolve(SAVING_MODE, SAVE_FAILED);

      assert.lengthOf(failed.pending, 1);

      failed.resolve(shareOf(MODE_DRAFT_CARD), Component.noop);
    });
  });

  it.effect('runs one share of the card when the save of a photo, which ended the share under way, fails', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const result = yield* toolResultOf(MODE_DRAFT_CARD);

      const uploading = UploadPhoto.make({
        draftId: MODE_DRAFT_CARD.id,
        file: PHOTO,
        slot: photoSlot('person'),
      });

      const failed = story
        .subscription(TOOL_RESULTS, receivedToolResult(result))
        .send(
          WidgetAppMessage.ChoseUploadFiles({
            files: [PHOTO],
            slot: photoSlot('person'),
          }),
        )
        .next(uploading, SAVE_FAILED)
        .end(uploading);

      assert.lengthOf(failed.pending, 1);

      failed.resolve(shareOf(MODE_DRAFT_CARD), Component.noop);
    });
  });

  it.effect('shares nothing of a card that arrives while a save is under way', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const result = yield* toolResultOf(MODE_DRAFT_CARD);

      const saving = story.subscription(TOOL_RESULTS, receivedToolResult(result)).send(CHOSE_MODE).keepPending(SAVING_MODE).subscription(TOOL_RESULTS, receivedToolResult(result));

      // The save and the watch of its length: no share joins them.
      assert.lengthOf(saving.pending, 2);

      saving.resolve(SAVING_MODE, SAVE_FAILED).resolve(shareOf(MODE_DRAFT_CARD), Component.noop);
    });
  });
});
