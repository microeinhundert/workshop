// @vitest-environment happy-dom

import { Dialog, DialogEvents, Drawer, DrawerEvents } from '@effect/ui-kit';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { LIGHTBOX_ID, LIGHTBOX_SHEET_KEY, SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { ADA_SAVED } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';
import { lightboxScene, OPEN_AT_FIRST } from '#tests/helpers/snapshot-lightbox-scene.ts';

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

/**
 * The Favorite button of the lightbox's action pill.
 */
const FAVORITE = HtmlLocator.role('button', {
  name: 'Favorite',
});

/**
 * The Reject button of the lightbox's action pill.
 */
const REJECT = HtmlLocator.role('button', {
  name: 'Reject',
});

/**
 * The Details button of the lightbox's action pill, which opens its details sheet.
 */
const DETAILS = HtmlLocator.role('button', {
  name: 'Details',
});

/**
 * The arrow to the next snapshot, which the open details sheet lies over.
 */
const NEXT_ARROW = HtmlLocator.role('button', {
  name: 'Next snapshot',
});

/**
 * The position of the snapshot among the gallery's, as the fixture reads it.
 */
const POSITION = Locator.text('1 of 3');

describe('Snapshot lightbox scene', () => {
  it.effect('keeps the next arrow in the dialog while its details sheet is open, the sheet lying over it', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene.keepPending('detail').expect(DETAILS_SHEET).toExist().expect(NEXT_ARROW).toExist();
    });
  });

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

  it.effect('tells the position of the snapshot among the gallery’s, and none while the gallery does not hold it', () => {
    return Effect.gen(function* () {
      const held = yield* lightboxScene(OPEN_AT_FIRST);

      const unheld = yield* lightboxScene({
        ...OPEN_AT_FIRST,
        position: Option.none(),
      });

      held.keepPending('detail').expect(POSITION).toExist();
      unheld.keepPending('detail').expect(POSITION).toBeAbsent();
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

  it.effect('asks to favorite the snapshot with the Favorite button of its action pill, which shows pressed while the snapshot is a favorite', () => {
    return Effect.gen(function* () {
      const plain = yield* lightboxScene(OPEN_AT_FIRST);

      const favorited = yield* lightboxScene({
        ...OPEN_AT_FIRST,
        favorite: Option.some(ADA_SAVED),
      });

      plain.keepPending('detail').expect(FAVORITE).toHaveAttribute('aria-pressed', 'false').click(FAVORITE).emitted(SnapshotLightboxEvents.RequestedToggleFavorite());
      favorited.keepPending('detail').expect(FAVORITE).toHaveAttribute('aria-pressed', 'true');
    });
  });

  it.effect('asks to reject the snapshot with the Reject button of its action pill', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene.keepPending('detail').click(REJECT).emitted(SnapshotLightboxEvents.RequestedReject());
    });
  });

  it.effect('keeps the Details button of its action pill, the trigger of its details sheet, after the sheet is closed', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .expect(DETAILS)
        .toExist()
        .childEmit(
          Drawer,
          LIGHTBOX_SHEET_KEY,
          DrawerEvents.RequestedClose({
            reason: 'close-press',
          }),
        )
        .expect(DETAILS)
        .toExist();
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
