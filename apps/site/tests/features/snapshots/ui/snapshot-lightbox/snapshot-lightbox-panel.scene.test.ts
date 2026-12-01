// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { type SnapshotDetail, SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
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
 * The panel of a detail whose authenticity has two reasons, strongest first.
 */
const twoReasonsPanel = HtmlScene.make(SnapshotPanelHost, {
  detail: Option.some(
    SnapshotDetailSchema.make({
      ...commonsSnapshotDetail(7),
      authenticity: {
        reasons: ['EXIF camera: FUJIFILM X100V', 'No editing software in the EXIF'],
        status: 'no-guarantee',
      },
    }),
  ),
  isFailed: false,
});

/**
 * The button that copies the snapshot's ID.
 */
const COPY_ID = HtmlLocator.role('button', {
  name: 'Copy ID',
});

/**
 * The element whose whole text is the given words, which a badge or a section title is.
 */
const exactText = (text: string) => {
  return Locator.text(text, {
    exact: true,
  });
};

/**
 * The shortcuts section of the panel.
 */
const SHORTCUTS = HtmlLocator.role('list');

describe('Snapshot lightbox panel scene', () => {
  it.effect('lists the title and every group of facts of the detail', () => {
    return Effect.gen(function* () {
      const scene = yield* loadedPanel;

      scene
        .expect(exactText('Photo 7'))
        .toExist()
        .expect(exactText('Dates'))
        .toExist()
        .expect(exactText('Camera'))
        .toExist()
        .expect(exactText('Location'))
        .toExist()
        .expect(exactText('Rights'))
        .toExist()
        .expect(exactText('Authenticity'))
        .toExist()
        .expect(Locator.text('Capture evidence'))
        .toExist()
        .expect(Locator.text('Upload evidence'))
        .toExist()
        .expect(Locator.text('Location evidence'))
        .toExist();
    });
  });

  it.effect('lists every reason of the authenticity section, one row each', () => {
    return Effect.gen(function* () {
      const scene = yield* twoReasonsPanel;

      scene.expect(exactText('EXIF camera: FUJIFILM X100V')).toExist().expect(exactText('No editing software in the EXIF')).toExist();
    });
  });

  it.effect('names the source, the licence and the size of the original under the title', () => {
    return Effect.gen(function* () {
      const scene = yield* loadedPanel;

      scene.expect(Locator.text('Commons · CC BY-SA 4.0 · 4000 × 3000 · 12 MP')).toExist();
    });
  });

  it.effect('states the facts of the photograph as tiles under About the photo', () => {
    return Effect.gen(function* () {
      const scene = yield* loadedPanel;

      scene
        .expect(exactText('About the photo'))
        .toExist()
        .expect(exactText('Commons'))
        .toExist()
        .expect(exactText('CC BY-SA 4.0'))
        .toExist()
        .expect(exactText('4000 × 3000 px'))
        .toExist()
        .expect(exactText('JPEG'))
        .toExist()
        .expect(exactText('5.2 MB'))
        .toExist()
        .expect(exactText('March 14, 2025'))
        .toExist()
        .expect(exactText('Ada Example'))
        .toExist()
        .expect(exactText('Camera'))
        .toExist();
    });
  });

  it.effect('names the title and badges the gallery knows while the detail still loads', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotPanelHost, {
        detail: Option.none(),
        hasCard: true,
        isFailed: false,
      });

      scene.expect(exactText('Photo 7')).toExist().expect(Locator.text('Commons · CC BY-SA 4.0')).toExist();
    });
  });

  it.effect('shows the snapshot’s ID as text under its title, with the hint to paste it in ChatGPT', () => {
    return Effect.gen(function* () {
      const scene = yield* loadedPanel;

      scene.expect(Locator.tag('code')).toHaveText('commons:7').expect(Locator.text('Paste this ID in ChatGPT to use it as the scene.')).toExist();
    });
  });

  it.effect('shows the ID and its copy button while the detail still loads', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotPanelHost, {
        detail: Option.none(),
        isFailed: false,
      });

      scene.expect(Locator.tag('code')).toHaveText('commons:7').expect(COPY_ID).toExist();
    });
  });

  it.effect('asks to copy the ID when Copy ID is pressed', () => {
    return Effect.gen(function* () {
      const scene = yield* loadedPanel;

      scene.click(COPY_ID).expect(HtmlLocator.label('Copies')).toHaveText('1');
    });
  });

  it.effect('links to the photograph’s page at its provider and the licence terms', () => {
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
        .toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0');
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

      scene.expect(SHORTCUTS).toHaveText('← Previous snapshot→ Next snapshotF Favorite, or take the favorite backR Reject, with a toast to undo itC Copy the snapshot IDD Download the originalEsc Close+ - 0 Zoom in, out and back (preview focused)');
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
