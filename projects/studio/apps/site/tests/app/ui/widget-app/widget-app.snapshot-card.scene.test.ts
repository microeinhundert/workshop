// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import { widgetSceneShowing } from '#tests/helpers/widget-scenes.ts';

/**
 * A one-pixel PNG, as the base64 thumbnail the tool result carries.
 */
const PICTURE_DATA = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/**
 * The tool result of `snapshot_preview` whose `_meta` carries a snapshot card of the given tiles.
 */
const toolResultOf = (snapshots: readonly Schema.Json[]) => {
  return {
    _meta: {
      'studio/snapshotCard': {
        snapshots,
      },
    },
    structuredContent: {
      snapshots: [],
    },
  };
};

/**
 * A tile of a snapshot with its title and thumbnail.
 */
const shownTile = (pageId: number) => {
  return {
    id: `commons:${pageId}`,
    picture: {
      data: PICTURE_DATA,
      mime: 'image/png',
    },
    title: `Photo ${pageId}`,
  };
};

/**
 * The pictures a person is shown, by their accessible names; each picture's blurred copy is hidden.
 */
const PICTURES = HtmlLocator.role('img');

describe('Widget snapshot card scenes', () => {
  it.effect('shows each snapshot as a tile with its thumbnail, title and snapshot ID', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing(toolResultOf([shownTile(1), shownTile(2)]));

      scene.expect(Locator.tag('header')).toHaveText('2 snapshots').expect(Locator.tag('article')).toHaveCount(2).expect(PICTURES).toHaveCount(2).expect(Locator.attr('alt', 'Photo 2')).toExist().expect(Locator.text('commons:1')).toExist();
    });
  });

  it.effect('keeps a tile without a thumbnail as its note, named by its snapshot ID', () => {
    return Effect.gen(function* () {
      const scene = yield* widgetSceneShowing(
        toolResultOf([
          {
            id: 'commons:99',
            note: 'No photograph commons:99',
          },
        ]),
      );

      scene.expect(Locator.tag('header')).toHaveText('Snapshot').expect(Locator.text('No preview')).toExist().expect(Locator.attr('aria-label', 'commons:99')).toExist().expect(PICTURES).toBeAbsent();
    });
  });
});
