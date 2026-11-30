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
import { ADA, ADA_FAVORITE, BEN, failedSaving, saved, saving } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { ADA_IN_SUMMER, ADA_OUT_OF_SUMMER, DELETE_SUMMER, RENAME_SUMMER, SUMMER, SUMMER_ID, SUMMER_MEMBERS, SUMMER_PAGE, SUMMER_PATH, summerAt } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { tileOf } from '#tests/helpers/snapshot-tile-locator.ts';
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
 * The key of the tools of Summer streets: its id and its name.
 */
const SUMMER_TOOLS = 'summer:Summer streets';

/**
 * The key of the tools of Summer streets once it is named Long days.
 */
const RENAMED_TOOLS = 'summer:Long days';

/**
 * The lightbox's request to put the snapshot it shows in, or take it out of, Summer streets.
 */
const TOGGLE_SUMMER = SnapshotLightboxEvents.RequestedToggleCollection({
  collectionId: SUMMER_ID,
});

/**
 * Summer streets after it was renamed Long days, holding Ben's snapshot alone.
 */
const RENAMED_MEMBERS = {
  collection: {
    ...SUMMER,
    name: 'Long days',
    size: 1,
  },
  members: SUMMER_MEMBERS.members.slice(0, 1),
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

      scene.loaded('collectionMembers', SUMMER_MEMBERS).childEmit(SnapshotCollectionTools, SUMMER_TOOLS, RENAME_REQUEST).expectExact(saving(RENAME_SUMMER)).resolve(saving(RENAME_SUMMER), saved(RENAME_SUMMER));
    });
  });

  it.effect('leaves for the list of the collections once its deletion is saved', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene
        .loaded('collectionMembers', SUMMER_MEMBERS)
        .childEmit(SnapshotCollectionTools, SUMMER_TOOLS, DELETE_REQUEST)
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
        .childEmit(SnapshotCollectionTools, SUMMER_TOOLS, DELETE_REQUEST)
        .resolve(saving(DELETE_SUMMER), failedSaving(DELETE_SUMMER, 'Studio could not delete the collection'))
        .sent(ToastProvider, choiceFailureToast('Studio could not delete the collection'));
    });
  });

  it.effect('starts its tools again, from the name the collection has, once a rename is saved', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: SUMMER_PAGE,
      });

      scene
        .loaded('collectionMembers', SUMMER_MEMBERS)
        .childEmit(SnapshotCollectionTools, SUMMER_TOOLS, RENAME_REQUEST)
        .resolve(saving(RENAME_SUMMER), saved(RENAME_SUMMER))
        .loaded('collectionMembers', RENAMED_MEMBERS)
        .childEmit(SnapshotCollectionTools, RENAMED_TOOLS, DELETE_REQUEST)
        .resolve(saving(DELETE_SUMMER), saved(DELETE_SUMMER))
        .resolve(
          Router.Push.make({
            route: StudioRoute.SnapshotCollections(),
          }),
          'navigated',
        );
    });
  });

  it.effect('keeps the lightbox usable for a snapshot taken out of its collection, so it can be put back', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: summerAt(ADA.id),
      });

      scene
        .loaded('collectionMembers', SUMMER_MEMBERS)
        .loaded('collections', {
          collections: [SUMMER],
        })
        .loaded('memberships', {
          memberships: [
            {
              collectionId: SUMMER_ID,
              snapshotId: ADA.id,
            },
          ],
        })
        .childEmit(SnapshotLightbox, SUMMER_PATH, TOGGLE_SUMMER)
        .expectExact(saving(ADA_OUT_OF_SUMMER))
        .resolve(saving(ADA_OUT_OF_SUMMER), saved(ADA_OUT_OF_SUMMER))
        .loaded('collectionMembers', RENAMED_MEMBERS)
        .loaded('memberships', {
          memberships: [],
        })
        .childEmit(SnapshotLightbox, SUMMER_PATH, TOGGLE_SUMMER)
        .expectExact(saving(ADA_IN_SUMMER))
        .resolve(saving(ADA_IN_SUMMER), saved(ADA_IN_SUMMER));
    });
  });
});
