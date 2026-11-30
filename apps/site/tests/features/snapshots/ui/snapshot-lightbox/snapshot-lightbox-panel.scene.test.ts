// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Effect, Option } from 'effect';

import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';
import { SnapshotPanelHost } from '#tests/helpers/snapshot-panel-host.ts';

/**
 * The panel of a loaded detail.
 */
const loadedPanel = HtmlScene.make(SnapshotPanelHost, {
  detail: Option.some(commonsSnapshotDetail(7)),
  isFailed: false,
});

/**
 * The shortcuts section of the panel.
 */
const SHORTCUTS = HtmlLocator.role('list');

describe('Snapshot lightbox panel scene', () => {
  it.effect('lists the title and every group of facts of the detail', () => {
    return Effect.gen(function* () {
      const scene = yield* loadedPanel;

      scene.expect(Locator.tag('h2')).toHaveText('Photo 7').expect(Locator.tag('h3')).toHaveCount(7).expect(Locator.text('Capture evidence')).toExist().expect(Locator.text('Upload evidence')).toExist().expect(Locator.text('Location evidence')).toExist();
    });
  });

  it.effect('links to the photograph’s page at its provider, the licence terms and the download of the original', () => {
    return Effect.gen(function* () {
      const scene = yield* loadedPanel;

      scene
        .expect(
          HtmlLocator.role('link', {
            name: 'View on Wikimedia Commons',
          }),
        )
        .toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:Photo_7.jpg')
        .expect(
          HtmlLocator.role('link', {
            name: 'Licence terms',
          }),
        )
        .toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0')
        .expect(
          HtmlLocator.role('link', {
            name: 'Download JPEG',
          }),
        )
        .toHaveAttribute('href', 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_7.jpg');
    });
  });

  it.effect('links to every origin of a photograph that another provider lists too', () => {
    return Effect.gen(function* () {
      const listedByBoth: SnapshotDetail = {
        ...commonsSnapshotDetail(7),
        alsoFrom: [
          {
            id: SnapshotIdSchema.make('openverse:00000000-0000-4000-8000-000000000007'),
            provider: 'openverse',
            sourceUrl: 'https://commons.wikimedia.org/w/index.php?curid=7',
          },
        ],
      };

      const scene = yield* HtmlScene.make(SnapshotPanelHost, {
        detail: Option.some(listedByBoth),
        isFailed: false,
      });

      scene
        .expect(
          HtmlLocator.role('link', {
            name: 'View on Openverse',
          }),
        )
        .toHaveAttribute('href', 'https://commons.wikimedia.org/w/index.php?curid=7');
    });
  });

  it.effect('lists the keyboard shortcuts', () => {
    return Effect.gen(function* () {
      const scene = yield* loadedPanel;

      scene.expect(SHORTCUTS).toHaveText('← Previous snapshot→ Next snapshotF Favorite, or take the favorite backR Reject, with a toast to undo itEsc Close+ - 0 Zoom in, out and back (preview focused)');
    });
  });

  it.effect('says the details load while they do, and still lists the shortcuts', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotPanelHost, {
        detail: Option.none(),
        isFailed: false,
      });

      scene.expect(HtmlLocator.role('status')).toHaveText('Loading details…').expect(Locator.text('Keyboard shortcuts')).toExist();
    });
  });

  it.effect('says why the details could not load', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotPanelHost, {
        detail: Option.none(),
        isFailed: true,
      });

      scene.expect(HtmlLocator.role('alert')).toHaveText('Photograph not found');
    });
  });
});
