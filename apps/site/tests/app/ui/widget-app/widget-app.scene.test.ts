// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect } from 'effect';

import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD, SHARE_ALIKE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { waitingWidgetScene, widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * The status line of a widget the host has told nothing a card shows.
 */
const WAITING = Locator.text('Waiting for the Studio…');

/**
 * The draft card of the widget.
 */
const DRAFT = Locator.attr('aria-label', 'Draft');

/**
 * The picture of a thumbnail.
 */
const PICTURE = Locator.tag('img');

layer(McpAppsBridge.layerTest)('Widget app scenes', (it) => {
  it.effect('waits for the tool result of the host', () => {
    return Effect.gen(function* () {
      const scene = yield* waitingWidgetScene;

      scene.expect(WAITING).toExist().expect(DRAFT).toBeAbsent();
    });
  });

  it.effect('shows a draft without attachments as two stand-ins and what it still needs', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(EMPTY_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene
        .expect(WAITING)
        .toBeAbsent()
        .expect(PICTURE)
        .toBeAbsent()
        .expect(Locator.text('draft-7'))
        .toExist()
        .expect(Locator.text('No prompt yet'))
        .toExist()
        .expect(Locator.text('Scene photo still needed'))
        .toExist()
        .expect(Locator.text('Person photo still needed'))
        .toExist();
    });
  });

  it.effect('shows the thumbnails, the prompt and the chosen options of a draft with a scene and a person', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(ATTACHED_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene
        .expect(PICTURE)
        .toHaveCount(2)
        .expect(Locator.text('Edit image 1 by replacing the person with the person from image 2.'))
        .toExist()
        .expect(Locator.text('Walk through'))
        .toExist()
        .expect(Locator.text('Both photos are attached. Next: Pose.'))
        .toExist()
        .expect(Locator.text('Share-alike'))
        .toBeAbsent();
    });
  });

  it.effect('warns about the share-alike licence of a snapshot scene beside its attribution', () => {
    return Effect.gen(function* () {
      const result = yield* toolResultOf(SHARE_ALIKE_DRAFT_CARD);
      const scene = yield* widgetSceneShowing(result);

      scene.expect(Locator.text('Ada Example / Wikimedia Commons')).toExist().expect(Locator.attr('role', 'note')).toExist();
    });
  });

  it.effect('keeps waiting when the host sends a result no card shows', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing({
        structuredContent: {
          status: 'ok',
        },
      });

      scene.expect(WAITING).toExist().expect(DRAFT).toBeAbsent();
    });
  });
});
