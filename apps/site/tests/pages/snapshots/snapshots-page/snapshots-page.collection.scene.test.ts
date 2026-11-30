// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { choiceFailureToast, copyToast } from '#src/features/snapshots/client/snapshot-choice-toasts.ts';
import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionToolsEvents } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools-messages.ts';
import { SnapshotCollectionTools } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools.ts';
import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { CopySnapshotId } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA, ADA_FAVORITE, BEN, failedSaving, saved, saving, tileOf } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { DELETE_SUMMER, RENAME_SUMMER, SUMMER, SUMMER_ID, SUMMER_MEMBERS, SUMMER_PAGE, SUMMER_PATH, summerAt } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The address change that names the given snapshot in the lightbox of Summer streets, from the one it names now.
 */
const patching = (from: typeof ADA.id, to: typeof ADA.id) => {
  return Router.PatchSearch.make({
    history: 'replace',
    patch: {
      snapshot: to,
    },
    route: summerAt(from),
    scroll: false,
  });
};

/**
 * The tools' request to delete Summer streets.
 */
const DELETE_REQUEST = SnapshotCollectionToolsEvents.RequestedCollection({
  change: SnapshotCollectionChoiceSchema.cases.Delete.make({
    id: SUMMER_ID,
  }),
});

/**
 * The tools' request to rename Summer streets to Long days.
 */
const RENAME_REQUEST = SnapshotCollectionToolsEvents.RequestedCollection({
  change: SnapshotCollectionChoiceSchema.cases.Rename.make({
    id: SUMMER_ID,
    name: 'Long days',
  }),
});

describe('Snapshots page of a collection', () => {
  it.effect('lists the snapshots of the collection newest first in the gallery’s layout, under its name', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene
        .loaded('collectionMembers', SUMMER_MEMBERS)
        .expect(tileOf('Photo 2'))
        .toExist()
        .expect(tileOf('Photo 1'))
        .toExist()
        .expect(
          HtmlLocator.role('heading', {
            name: 'Summer streets',
          }),
        )
        .toExist();
    });
  });

  it.effect('says how to fill a collection while it is empty', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene
        .loaded('collectionMembers', {
          collection: SUMMER,
          members: [],
        })
        .expect(Locator.text('No snapshots in this collection yet. Open a snapshot, then press the collection to add it.'))
        .toExist();
    });
  });

  it.effect('shows the next snapshot of the collection the lightbox asks for in the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: summerAt(BEN.id),
      });

      scene.loaded('collectionMembers', SUMMER_MEMBERS).childEmit(SnapshotLightbox, SUMMER_PATH, SnapshotLightboxEvents.RequestedNext()).resolve(patching(BEN.id, ADA.id), 'navigated');
    });
  });

  it.effect('shows the previous snapshot of the collection the lightbox asks for in the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: summerAt(ADA.id),
      });

      scene.loaded('collectionMembers', SUMMER_MEMBERS).childEmit(SnapshotLightbox, SUMMER_PATH, SnapshotLightboxEvents.RequestedPrevious()).resolve(patching(ADA.id, BEN.id), 'navigated');
    });
  });

  it.effect('stays on the last snapshot of the collection when the lightbox asks for a next one', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: summerAt(ADA.id),
      });

      scene.loaded('collectionMembers', SUMMER_MEMBERS).childEmit(SnapshotLightbox, SUMMER_PATH, SnapshotLightboxEvents.RequestedNext()).expectNone();
    });
  });

  it.effect('copies the ID of the tile whose Copy ID button is pressed, as the gallery does', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene
        .loaded('collectionMembers', SUMMER_MEMBERS)
        .click(
          HtmlLocator.role('button', {
            name: 'Copy ID of Photo 1',
          }),
        )
        .resolve(
          CopySnapshotId.make({
            id: ADA.id,
          }),
          SnapshotsPageMessage.SucceededCopySnapshotId(),
        )
        .sent(ToastProvider, copyToast(true));
    });
  });

  it.effect('favorites the snapshot of a focused tile with the F key, as the gallery does', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene.loaded('collectionMembers', SUMMER_MEMBERS).keydown(tileOf('Photo 1'), 'f').expectExact(saving(ADA_FAVORITE)).resolve(saving(ADA_FAVORITE), saved(ADA_FAVORITE));
    });
  });

  it.effect('saves the new name its tools ask for', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene.loaded('collectionMembers', SUMMER_MEMBERS).childEmit(SnapshotCollectionTools, RENAME_REQUEST).expectExact(saving(RENAME_SUMMER)).resolve(saving(RENAME_SUMMER), saved(RENAME_SUMMER));
    });
  });

  it.effect('leaves for the list of the collections once its deletion is saved', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene
        .loaded('collectionMembers', SUMMER_MEMBERS)
        .childEmit(SnapshotCollectionTools, DELETE_REQUEST)
        .resolve(saving(DELETE_SUMMER), saved(DELETE_SUMMER))
        .resolve(
          Router.Push.make({
            route: StudioRoute.SnapshotCollections(),
          }),
          'navigated',
        );
    });
  });

  it.effect('stays and tells in a toast why its deletion could not be saved', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene
        .loaded('collectionMembers', SUMMER_MEMBERS)
        .childEmit(SnapshotCollectionTools, DELETE_REQUEST)
        .resolve(saving(DELETE_SUMMER), failedSaving(DELETE_SUMMER, 'Studio could not delete the collection'))
        .sent(ToastProvider, choiceFailureToast('Studio could not delete the collection'));
    });
  });
});
