import { Component } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { ShareThumbnails, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD, SHARING_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { receivedToolResult, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

/**
 * The widget as a story, before any tool result arrives.
 */
const widgetStory = Story.make(WidgetApp, {
  canUpload: true,
  origin: 'https://studio.example.org',
});

describe('Widget app story, sharing thumbnails with the model', () => {
  it.effect('shares the thumbnails of a draft card that says they are for the model', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const result = yield* toolResultOf(SHARING_DRAFT_CARD);

      story.subscription(TOOL_RESULTS, receivedToolResult(result)).resolve(
        ShareThumbnails.make({
          draftId: SHARING_DRAFT_CARD.id,
          thumbnails: SHARING_DRAFT_CARD.thumbnails,
        }),
        Component.noop,
      );

      assert.deepStrictEqual(story.model.result, Option.some(result));
    });
  });

  it.effect.each([
    {
      card: ATTACHED_DRAFT_CARD,
      description: 'keeps its thumbnails for the widget',
    },
    {
      card: DraftCardSchema.make({
        ...EMPTY_DRAFT_CARD,
        sharesThumbnails: true,
      }),
      description: 'has no thumbnails',
    },
  ])('shares nothing of a draft card that $description', ({ card }) => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const result = yield* toolResultOf(card);

      story.subscription(TOOL_RESULTS, receivedToolResult(result));

      assert.deepStrictEqual(story.pending, []);
    });
  });
});
