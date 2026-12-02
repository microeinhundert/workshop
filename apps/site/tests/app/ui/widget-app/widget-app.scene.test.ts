// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD, SHARE_ALIKE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { waitingWidgetScene, widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * The busy stand-in card of a widget the host has told nothing a card shows.
 */
const WAITING = Locator.attr('aria-busy', 'true');

/**
 * The draft card of the widget.
 */
const DRAFT = Locator.attr('aria-label', 'Draft');

/**
 * The picture of a thumbnail.
 */
const PICTURE = HtmlLocator.role('img');

describe('Widget app scenes', () => {
  it.effect('shows a loading card that announces what loads until the host sends its tool result', () => {
    return Effect.gen(function* () {
      const scene = yield* waitingWidgetScene;

      scene.expect(WAITING).toExist().expect(Locator.text('Loading the Studio card')).toExist().expect(DRAFT).toBeAbsent();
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
        .expect(Locator.text('Still needed: Scene photo and Person photo'))
        .toExist()
        .expect(Locator.text('Waiting for you'))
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
        .expect(Locator.text('Next: Pose'))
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
