// @vitest-environment happy-dom

import { Dialog, DialogEvents, Drawer, DrawerEvents } from '@effect/ui-kit';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { InertPage } from '@studio/ui/shared/ui/modal/inert-page.ts';
import { TrackZoomGestures } from '@studio/ui/shared/ui/pan-zoom/zoom-gestures.ts';
import { Effect, Option } from 'effect';

import { LIGHTBOX_ID, LIGHTBOX_SHEET_KEY, SnapshotLightboxEvents, type SnapshotLightboxProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightboxNoDeps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { commonsSnapshotDetail, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * How the last save of a rating and notes stands while none runs and none failed.
 */
const IDLE_ASSESSMENT = {
  failure: Option.none(),
  isSaving: false,
};

/**
 * The lightbox's props while it shows the first of two snapshots: a neighbour after it, none before.
 */
const OPEN_AT_FIRST: typeof SnapshotLightboxProps.Type = {
  assessment: IDLE_ASSESSMENT,
  card: Option.some(commonsSnapshotTakenOn(1, '2025-03-14')),
  collections: [],
  favorite: Option.none(),
  hasNext: true,
  hasPrevious: false,
  id: Option.some(SnapshotIdSchema.make('commons:1')),
  isOpen: true,
  licenceMode: 'commercial',
};

/**
 * A scene of the lightbox with the given props; an open one has its inert page and the zoom of its photograph
 * acknowledged.
 */
const lightboxScene = (props: typeof OPEN_AT_FIRST) => {
  return Effect.map(HtmlScene.make(SnapshotLightboxNoDeps, props), (scene) => {
    if (!props.isOpen) {
      return scene;
    }

    return scene
      .expectMount(
        InertPage({
          open: true,
        }),
      )
      .expectMount(
        TrackZoomGestures({
          isShown: true,
        }),
      );
  });
};

/**
 * The lightbox's dialog.
 */
const DIALOG = HtmlLocator.role('dialog', {
  name: 'Snapshot detail',
});

/**
 * The lightbox's details sheet, which is open until it is closed.
 */
const DETAILS_SHEET = HtmlLocator.role('dialog', {
  name: 'Details',
});

describe('Snapshot lightbox scene', () => {
  it.effect('draws a dialog while it is open and none once its snapshot is closed', () => {
    return Effect.gen(function* () {
      const open = yield* lightboxScene(OPEN_AT_FIRST);

      const closed = yield* lightboxScene({
        ...OPEN_AT_FIRST,
        isOpen: false,
      });

      open.keepPending('detail').expect(DIALOG).toExist();
      closed.keepPending('detail').expect(DIALOG).toBeAbsent();
    });
  });

  it.effect('asks for the next snapshot with the right arrow key', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'ArrowRight',
        })
        .emitted(SnapshotLightboxEvents.RequestedNext());
    });
  });

  it.effect('asks for the previous snapshot with the left arrow key', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene({
        ...OPEN_AT_FIRST,
        hasNext: false,
        hasPrevious: true,
      });

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'ArrowLeft',
        })
        .emitted(SnapshotLightboxEvents.RequestedPrevious());
    });
  });

  it.effect('asks for no snapshot beyond the gallery’s first', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'ArrowLeft',
        })
        .expectNone();
    });
  });

  it.effect('asks to favorite the snapshot with the F key and to reject it with the R key', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'f',
        })
        .emitted(SnapshotLightboxEvents.RequestedToggleFavorite())
        .fireDocument('keydown', {
          key: 'r',
        })
        .emitted(SnapshotLightboxEvents.RequestedReject());
    });
  });

  it.effect('ignores the F and R keys while a text field has focus, such as the notes', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          editable: true,
          key: 'f',
        })
        .expectIgnored();
    });
  });

  it.effect('ignores the arrow keys while a text field has focus', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          editable: true,
          key: 'ArrowRight',
        })
        .expectIgnored();
    });
  });

  it.effect('asks to copy the snapshot’s ID with the C key', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'c',
        })
        .emitted(SnapshotLightboxEvents.RequestedCopyId());
    });
  });

  it.effect('asks to copy the snapshot’s ID with the C key typed in capitals', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'C',
        })
        .emitted(SnapshotLightboxEvents.RequestedCopyId());
    });
  });

  it.effect('ignores the C key while a text field has focus', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          editable: true,
          key: 'c',
        })
        .expectIgnored();
    });
  });

  it.effect('keeps its dialog once the detail of its snapshot has loaded', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene.loaded('detail', commonsSnapshotDetail(1)).expect(DIALOG).toExist();
    });
  });

  it.effect('asks to close when its dialog, found by its key, is dismissed', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .childEmit(
          Dialog,
          LIGHTBOX_ID,
          DialogEvents.RequestedClose({
            reason: 'escape-key',
          }),
        )
        .emitted(SnapshotLightboxEvents.RequestedClose());
    });
  });

  it.effect('asks to close the snapshot with one Escape, which the open details sheet hears first', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .childEmit(
          Drawer,
          LIGHTBOX_SHEET_KEY,
          DrawerEvents.RequestedClose({
            reason: 'escape-key',
          }),
        )
        .emitted(SnapshotLightboxEvents.RequestedClose());
    });
  });

  it.effect('closes its details sheet, found by its key, without asking to close the snapshot', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .expect(DETAILS_SHEET)
        .toExist()
        .childEmit(
          Drawer,
          LIGHTBOX_SHEET_KEY,
          DrawerEvents.RequestedClose({
            reason: 'close-press',
          }),
        )
        .expect(DETAILS_SHEET)
        .toBeAbsent();
    });
  });
});
