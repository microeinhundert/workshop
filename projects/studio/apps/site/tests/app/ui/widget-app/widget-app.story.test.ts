import { Component } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { OpenLink, WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { EMPTY_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { receivedToolResult, TOOL_RESULTS } from '#tests/helpers/widget-scenes.ts';

/**
 * The tool result of a tool that sent only a status.
 */
const STATUS_RESULT = {
  structuredContent: {
    status: 'ok',
  },
};

/**
 * The origin the widget was served with, not the Studio's own, so the story shows the command takes the prop.
 */
const SERVED_ORIGIN = 'https://studio.example.org';

/**
 * A link the widget is asked to open.
 */
const LINK = 'https://studio.example/a';

/**
 * The widget as a story, before any tool result arrives: a story runs no Subscription, so each result is delivered by
 * key.
 */
const widgetStory = Story.make(WidgetApp, {
  canUpload: true,
  origin: SERVED_ORIGIN,
});

describe('Widget app story', () => {
  it.effect('holds no card until the host sends a tool result', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;

      assert.deepStrictEqual(story.model.card, Option.none());
    });
  });

  it.effect('hears the host through the tool results subscription', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;

      assert.deepStrictEqual(story.subscriptions, [TOOL_RESULTS]);
    });
  });

  it.effect('holds no card for a tool result that no card shows', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;
      const draft = yield* toolResultOf(EMPTY_DRAFT_CARD);

      story.subscription(TOOL_RESULTS, receivedToolResult(draft)).subscription(TOOL_RESULTS, receivedToolResult(STATUS_RESULT));

      assert.deepStrictEqual(story.model.card, Option.none());
    });
  });

  it.effect('asks the host to open a link once asked', () => {
    return Effect.gen(function* () {
      const story = yield* widgetStory;

      story
        .send(
          WidgetAppMessage.RequestedOpenLink({
            url: LINK,
          }),
        )
        .resolve(
          OpenLink.make({
            origin: SERVED_ORIGIN,
            url: LINK,
          }),
          Component.noop,
        );
    });
  });
});
