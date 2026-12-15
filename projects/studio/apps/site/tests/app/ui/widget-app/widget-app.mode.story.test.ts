import { Component } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { ChooseMode, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { savingMode } from '#tests/helpers/card-saves.ts';
import { EMPTY_DRAFT_CARD, MODE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';
import { cardSummary } from '#tests/helpers/widget-card-summary.ts';
import { receivedToolResult, shareOf, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

/**
 * The widget as a story, before any tool result arrives.
 */
const widgetStory = Story.make(WidgetApp, {
  canUpload: true,
  origin: 'https://studio.example.org',
});

/**
 * The message that the user chose Surprise me on the card.
 */
const CHOSE_SURPRISE_ME = WidgetAppMessage.ChoseMode({
  mode: SURPRISE_ME_MODE,
});

/**
 * The widget as a story once the host sent the card of a draft with the given tool result.
 */
const storyShowing = Effect.fnUntraced(function* (card: typeof MODE_DRAFT_CARD) {
  const story = yield* widgetStory;
  const result = yield* toolResultOf(card);

  story.subscription(TOOL_RESULTS, receivedToolResult(result)).resolve(shareOf(card), Component.noop);

  return story;
});

describe('Widget app story, generation mode', () => {
  it.effect('shows the choice saving and saves the mode to the draft of its card, then shows the reason and shares the card when the command answers a failure', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowing(MODE_DRAFT_CARD);
      const sent = story.send(CHOSE_SURPRISE_ME);

      assert.deepStrictEqual(story.model.upload, savingMode(SURPRISE_ME_MODE));

      sent
        .resolve(
          ChooseMode.make({
            draftId: MODE_DRAFT_CARD.id,
            mode: SURPRISE_ME_MODE,
          }),
          WidgetAppMessage.FailedChooseMode({
            message: 'Try again.',
          }),
        )
        .resolve(shareOf(MODE_DRAFT_CARD), Component.noop);

      assert.deepStrictEqual(
        story.model.upload,
        UploadStatusSchema.cases.Failed.make({
          message: 'Try again.',
        }),
      );
    });
  });

  it.effect('holds the saved draft and ends the save once the mode is saved', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowing(MODE_DRAFT_CARD);
      const saved = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story.send(CHOSE_SURPRISE_ME).resolve(
        ChooseMode.make({
          draftId: MODE_DRAFT_CARD.id,
          mode: SURPRISE_ME_MODE,
        }),
        WidgetAppMessage.SucceededChooseMode({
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

  it.effect('keeps the card of a tool result the host sent while the mode saved, and ends the save', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowing(MODE_DRAFT_CARD);
      const saved = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story
        .send(CHOSE_SURPRISE_ME)
        .keepPending(
          ChooseMode.make({
            draftId: MODE_DRAFT_CARD.id,
            mode: SURPRISE_ME_MODE,
          }),
        )
        .subscription(
          TOOL_RESULTS,
          receivedToolResult({
            _meta: {
              'studio/resultCard': {
                images: [
                  {
                    draftId: 'draft-9',
                    requestId: 'request-9',
                    status: 'Ready',
                  },
                ],
              },
            },
          }),
        )
        .resolve(
          ChooseMode.make({
            draftId: MODE_DRAFT_CARD.id,
            mode: SURPRISE_ME_MODE,
          }),
          WidgetAppMessage.SucceededChooseMode({
            result: saved,
          }),
        );

      assert.deepStrictEqual(
        [cardSummary(story.model.card), story.model.upload],
        [
          Option.some({
            statuses: ['Ready'],
            tag: 'ResultCard',
          }),
          UploadStatusSchema.cases.Idle.make({}),
        ],
      );
    });
  });

  it.effect('ignores a second choice while the first is saving', () => {
    return Effect.gen(function* () {
      const story = yield* storyShowing(MODE_DRAFT_CARD);

      const choosing = ChooseMode.make({
        draftId: MODE_DRAFT_CARD.id,
        mode: SURPRISE_ME_MODE,
      });

      const kept = story.send(CHOSE_SURPRISE_ME).keepPending(choosing);

      kept.send(CHOSE_SURPRISE_ME);

      // The save and the watch of its length: a second choice starts neither again.
      assert.lengthOf(kept.pending, 2);

      kept
        .resolve(
          choosing,
          WidgetAppMessage.FailedChooseMode({
            message: 'Try again.',
          }),
        )
        .resolve(shareOf(MODE_DRAFT_CARD), Component.noop);
    });
  });

  it.effect('does nothing while the widget shows no draft card', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;

      story.send(CHOSE_SURPRISE_ME);

      assert.deepStrictEqual(story.model.upload, UploadStatusSchema.cases.Idle.make({}));
    });
  });
});
