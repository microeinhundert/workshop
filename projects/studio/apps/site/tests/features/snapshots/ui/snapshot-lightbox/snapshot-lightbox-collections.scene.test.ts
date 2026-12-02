// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { SUMMER_ID, WINTER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';
import { SnapshotPanelHost } from '#tests/helpers/snapshot-panel-host.ts';

/**
 * The details panel of the snapshot with two collections listed, of which Summer streets holds it.
 */
const panelWithCollections = (hasCard: boolean) => {
  return HtmlScene.make(SnapshotPanelHost, {
    collections: [
      {
        id: SUMMER_ID,
        isMember: true,
        name: 'Summer streets',
      },
      {
        id: WINTER_ID,
        isMember: false,
        name: 'Winter lights',
      },
    ],
    detail: Option.some(commonsSnapshotDetail(7)),
    hasCard,
    isFailed: false,
  });
};

/**
 * The button of the collection Summer streets.
 */
const SUMMER = HtmlLocator.role('button', {
  name: 'Summer streets',
});

/**
 * The button of the collection Winter lights.
 */
const WINTER = HtmlLocator.role('button', {
  name: 'Winter lights',
});

describe('Snapshot lightbox collections scene', () => {
  it.effect('presses the collections that hold the snapshot', () => {
    return Effect.gen(function* () {
      const scene = yield* panelWithCollections(true);

      scene.expect(SUMMER).toHaveAttribute('aria-pressed', 'true').expect(WINTER).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it.effect('tells which collection was pressed', () => {
    return Effect.gen(function* () {
      const scene = yield* panelWithCollections(true);

      scene.click(WINTER).expect(HtmlLocator.label('Toggled')).toHaveText(WINTER_ID);
    });
  });

  it.effect('takes the snapshot out of a collection that holds it even when the gallery holds no record of it', () => {
    return Effect.gen(function* () {
      const scene = yield* panelWithCollections(false);

      scene.click(SUMMER).expect(HtmlLocator.label('Toggled')).toHaveText(SUMMER_ID);
    });
  });

  it.effect('turns off the collections that do not hold the snapshot while the gallery holds no record of it to add', () => {
    return Effect.gen(function* () {
      const scene = yield* panelWithCollections(false);

      scene.expect(WINTER).toBeDisabled();
    });
  });

  it.effect('links to the page that makes and manages the collections', () => {
    return Effect.gen(function* () {
      const scene = yield* panelWithCollections(true);

      scene
        .expect(
          HtmlLocator.role('link', {
            name: 'Make and manage collections',
          }),
        )
        .toHaveAttribute('href', '/snapshots/collections');
    });
  });
});
