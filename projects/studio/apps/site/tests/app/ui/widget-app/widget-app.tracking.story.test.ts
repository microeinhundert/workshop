import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { TrackGeneration, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import type { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { cardSummary } from '#tests/helpers/widget-card-summary.ts';
import { receivedToolResult, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

/**
 * The generation the cards of these tests show.
 */
const GENERATION = {
  draftId: DraftIdSchema.make('draft-1'),
  requestId: RequestIdSchema.make('request-1'),
};

/**
 * The poll of the generation.
 */
const TRACKING = TrackGeneration.make(GENERATION);

/**
 * An image of a result card, as its tool result carries it.
 */
interface CardImage {
  readonly draftId: string;
  readonly [key: string]: string;
  readonly requestId: string;
  readonly status: typeof GenerationStatusSchema.Type;
}

/**
 * An image of a result card at the given status, of the generation or of the request named.
 */
const imageAt = (status: typeof GenerationStatusSchema.Type, requestId: string = GENERATION.requestId): CardImage => {
  return {
    draftId: GENERATION.draftId,
    requestId,
    status,
  };
};

/**
 * The tool result of a result card of the given images.
 */
const resultOf = (...images: readonly CardImage[]) => {
  return {
    _meta: {
      'studio/resultCard': {
        images,
      },
    },
  };
};

/**
 * The widget as a story, before any tool result arrives.
 */
const widgetStory = Story.make(WidgetApp, {
  canUpload: true,
  origin: 'https://studio.example.org',
});

describe('Widget app story, generation tracking', () => {
  it.effect('polls the generation of a result card whose one image is still generating, and again while the answer still is', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const generating = resultOf(imageAt('Generating'));

      story
        .subscription(TOOL_RESULTS, receivedToolResult(resultOf(imageAt('Pending'))))
        .resolve(
          TRACKING,
          WidgetAppMessage.SucceededTrackGeneration({
            result: generating,
          }),
        )
        .resolve(TRACKING, WidgetAppMessage.FailedTrackGeneration());

      assert.deepStrictEqual(
        cardSummary(story.model.card),
        Option.some({
          statuses: ['Generating'],
          tag: 'ResultCard',
        }),
      );
    });
  });

  it.effect('shows the card of a finished generation and polls no further', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const ready = resultOf(imageAt('Ready'));

      story.subscription(TOOL_RESULTS, receivedToolResult(resultOf(imageAt('Pending')))).resolve(
        TRACKING,
        WidgetAppMessage.SucceededTrackGeneration({
          result: ready,
        }),
      );

      assert.deepStrictEqual(
        cardSummary(story.model.card),
        Option.some({
          statuses: ['Ready'],
          tag: 'ResultCard',
        }),
      );
      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect('ends the poll in flight when the card of a finished generation arrives', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const ready = resultOf(imageAt('Ready'));

      story.subscription(TOOL_RESULTS, receivedToolResult(resultOf(imageAt('Pending')))).subscription(TOOL_RESULTS, receivedToolResult(ready));

      assert.deepStrictEqual(
        cardSummary(story.model.card),
        Option.some({
          statuses: ['Ready'],
          tag: 'ResultCard',
        }),
      );
      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect.each([
    {
      card: resultOf(imageAt('Ready')),
      name: 'a finished image',
    },
    {
      card: resultOf(imageAt('Failed')),
      name: 'an ended image',
    },
    {
      card: resultOf(imageAt('Pending'), imageAt('Pending', 'request-2')),
      name: 'a group',
    },
  ])('polls nothing for the card of $name', ({ card }) => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;

      story.subscription(TOOL_RESULTS, receivedToolResult(card));

      assert.deepStrictEqual(story.pending, []);
    });
  });
});
