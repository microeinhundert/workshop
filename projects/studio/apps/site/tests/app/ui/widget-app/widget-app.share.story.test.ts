import { Component } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { ChooseMode, ShareThumbnails, UploadPhoto, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD, MODE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';
import { receivedToolResult, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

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

      assert.deepStrictEqual(story.model.result, Option.some(result));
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

  it.effect.each([
    {
      chosen: WidgetAppMessage.ChoseMode({
        mode: SURPRISE_ME_MODE,
      }),
      name: 'a mode',
      save: ChooseMode.make({
        draftId: MODE_DRAFT_CARD.id,
        mode: SURPRISE_ME_MODE,
      }),
    },
    {
      chosen: WidgetAppMessage.ChoseUploadFiles({
        files: [PHOTO],
        slot: photoSlot('person'),
      }),
      name: 'a photo',
      save: UploadPhoto.make({
        draftId: MODE_DRAFT_CARD.id,
        file: PHOTO,
        slot: photoSlot('person'),
      }),
    },
  ])('ends the share of the card under way when the user chooses $name, whose save shares the saved draft itself', ({ chosen, save }) => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const result = yield* toolResultOf(MODE_DRAFT_CARD);

      story.subscription(TOOL_RESULTS, receivedToolResult(result)).send(chosen).resolve(save, SAVE_FAILED);

      assert.deepStrictEqual(story.pending, []);
    });
  });
});
