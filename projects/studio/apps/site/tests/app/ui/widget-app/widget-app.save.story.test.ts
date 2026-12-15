import { Component } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { WidgetAppMessage, WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { ChooseMode, UploadPhoto, WatchSave, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { photoSlot } from '#src/features/drafts/model/upload-slot.ts';
import { slowedSave, UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { savingMode } from '#tests/helpers/card-saves.ts';
import { ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD, MODE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';
import { receivedToolResult, shareOf, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

/**
 * The photo the user chose.
 */
const PHOTO = new File(['photo'], 'photo.png', {
  type: 'image/png',
});

/**
 * The save of the mode Surprise me to the draft of the card that offers the modes.
 */
const SAVING_MODE = ChooseMode.make({
  draftId: MODE_DRAFT_CARD.id,
  mode: SURPRISE_ME_MODE,
});

/**
 * The upload of the photo to the person slot of that draft.
 */
const UPLOADING = UploadPhoto.make({
  draftId: MODE_DRAFT_CARD.id,
  file: PHOTO,
  slot: photoSlot('person'),
});

/**
 * The widget as a story, showing the draft card that offers the modes, whose thumbnails it has shared.
 */
const storyShowingModes = Effect.gen(function* () {
  const story = yield* Story.make(WidgetApp, {
    canUpload: true,
    origin: 'https://studio.example.org',
  });

  const result = yield* toolResultOf(MODE_DRAFT_CARD);

  return story.subscription(TOOL_RESULTS, receivedToolResult(result)).resolve(shareOf(MODE_DRAFT_CARD), Component.noop);
});

/**
 * The card the widget shows for a draft card.
 */
const shown = (card: typeof MODE_DRAFT_CARD) => {
  return Option.some(
    WidgetCard.DraftCard({
      card,
    }),
  );
};

describe('Widget app story, the answer of a save', () => {
  it.effect('shows the saved draft and shares its thumbnails when no tool result arrived while the mode saved', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowingModes;
      const answer = yield* toolResultOf(ATTACHED_DRAFT_CARD);

      story
        .send(
          WidgetAppMessage.ChoseMode({
            mode: SURPRISE_ME_MODE,
          }),
        )
        .resolve(
          SAVING_MODE,
          WidgetAppMessage.SucceededChooseMode({
            result: answer,
          }),
        );

      assert.deepStrictEqual(story.model.card, shown(ATTACHED_DRAFT_CARD));

      story.resolve(shareOf(ATTACHED_DRAFT_CARD), Component.noop);
    });
  });

  it.effect('keeps the newer tool result of the same draft that arrived while the mode saved, and shares its thumbnails', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowingModes;
      const newer = yield* toolResultOf(ATTACHED_DRAFT_CARD);
      const answer = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story
        .send(
          WidgetAppMessage.ChoseMode({
            mode: SURPRISE_ME_MODE,
          }),
        )
        .keepPending(SAVING_MODE)
        .subscription(TOOL_RESULTS, receivedToolResult(newer))
        .resolve(
          SAVING_MODE,
          WidgetAppMessage.SucceededChooseMode({
            result: answer,
          }),
        );

      assert.deepStrictEqual([story.model.card, story.model.upload], [shown(ATTACHED_DRAFT_CARD), UploadStatusSchema.cases.Idle.make({})]);

      story.resolve(shareOf(ATTACHED_DRAFT_CARD), Component.noop);
    });
  });

  it.effect('keeps the newer tool result of the same draft that arrived while the photo uploaded, and shares its thumbnails', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowingModes;
      const newer = yield* toolResultOf(ATTACHED_DRAFT_CARD);
      const answer = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story
        .send(
          WidgetAppMessage.ChoseUploadFiles({
            files: [PHOTO],
            slot: photoSlot('person'),
          }),
        )
        .keepPending(UPLOADING)
        .subscription(TOOL_RESULTS, receivedToolResult(newer))
        .resolve(
          UPLOADING,
          WidgetAppMessage.SucceededUploadPhoto({
            result: answer,
          }),
        );

      assert.deepStrictEqual([story.model.card, story.model.upload], [shown(ATTACHED_DRAFT_CARD), UploadStatusSchema.cases.Idle.make({})]);

      story.resolve(shareOf(ATTACHED_DRAFT_CARD), Component.noop);
    });
  });

  it.effect('ends the watch of a save when the save answers before the watch does', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowingModes;
      const answer = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story
        .send(
          WidgetAppMessage.ChoseMode({
            mode: SURPRISE_ME_MODE,
          }),
        )
        .resolve(
          SAVING_MODE,
          WidgetAppMessage.SucceededChooseMode({
            result: answer,
          }),
        );

      assert.deepStrictEqual(
        Array.map(story.interrupted, ({ name }) => {
          return name;
        }),
        [WatchSave.make({}).name],
      );
    });
  });

  it.effect('says the save is slow once its watch answers, and ends the save’s status with its answer', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowingModes;
      const answer = yield* toolResultOf(EMPTY_DRAFT_CARD);
      const watching = WatchSave.make({});

      story
        .send(
          WidgetAppMessage.ChoseMode({
            mode: SURPRISE_ME_MODE,
          }),
        )
        .keepPending(SAVING_MODE)
        .resolve(watching, WidgetAppMessage.SlowedSave());

      assert.deepStrictEqual(story.model.upload, slowedSave(savingMode(SURPRISE_ME_MODE)));

      story.resolve(
        SAVING_MODE,
        WidgetAppMessage.SucceededChooseMode({
          result: answer,
        }),
      );

      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
      assert.lengthOf(story.pending, 0);
    });
  });
});
