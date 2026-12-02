// @vitest-environment happy-dom

import { ToastProvider } from '@effect/ui-kit';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { choiceFailureToast } from '#src/features/snapshots/client/snapshot-choice-toasts.ts';
import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionCreateEvents } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-messages.ts';
import { SnapshotCollectionCreate } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create.ts';
import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA, BEN, failedSaving, PAGE, saved, saving } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { ADA_IN_SUMMER, ADA_OUT_OF_SUMMER, AUTUMN_ID, MAKE_AUTUMN, SUMMER, SUMMER_ID, SUMMER_PATH, WINTER } from '#tests/helpers/snapshot-collection-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The page of the gallery with its lightbox open at Ada's snapshot.
 */
const GALLERY_AT_ADA = StudioRoute.Snapshots({
  search: {
    snapshot: ADA.id,
  },
});

/**
 * The lightbox's request to put the snapshot it shows in, or take it out of, Summer streets.
 */
const TOGGLE_SUMMER = SnapshotLightboxEvents.RequestedToggleCollection({
  collectionId: SUMMER_ID,
});

/**
 * The form's request to make Autumn.
 */
const MAKE_AUTUMN_REQUEST = SnapshotCollectionCreateEvents.RequestedCollection({
  change: SnapshotCollectionChoiceSchema.cases.Create.make({
    id: AUTUMN_ID,
    name: 'Autumn',
  }),
});

describe('Snapshots page of the collections', () => {
  it.effect('links each collection to its page, with how many snapshots it holds', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.SnapshotCollections(),
      });

      scene
        .loaded('collections', {
          collections: [WINTER, SUMMER],
        })
        .expect(Locator.attr('href', SUMMER_PATH))
        .toExist()
        .expect(Locator.text('2 snapshots'))
        .toExist()
        .expect(
          HtmlLocator.role('heading', {
            name: 'Collections',
          }),
        )
        .toExist();
    });
  });

  it.effect('says how to start while there is no collection', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.SnapshotCollections(),
      });

      scene
        .expect(
          HtmlLocator.role('heading', {
            name: 'No collections yet',
          }),
        )
        .toExist()
        .expect(Locator.text('Make a collection above, then add snapshots to it from a snapshot’s details.'))
        .toExist();
    });
  });

  it.effect('saves a new collection when the form is submitted with a name', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.SnapshotCollections(),
      });

      scene.childEmit(SnapshotCollectionCreate, 'create-none', MAKE_AUTUMN_REQUEST).expectExact(saving(MAKE_AUTUMN)).resolve(saving(MAKE_AUTUMN), saved(MAKE_AUTUMN));
    });
  });

  it.effect('starts the form again, with no id held, once a collection it asked for is saved', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.SnapshotCollections(),
      });

      scene
        .childEmit(SnapshotCollectionCreate, 'create-none', MAKE_AUTUMN_REQUEST)
        .resolve(saving(MAKE_AUTUMN), saved(MAKE_AUTUMN))
        .childEmit(SnapshotCollectionCreate, 'create-autumn', MAKE_AUTUMN_REQUEST)
        .expectExact(saving(MAKE_AUTUMN))
        .resolve(saving(MAKE_AUTUMN), saved(MAKE_AUTUMN));
    });
  });

  it.effect('keeps the form, and the id it holds, while the list of collections changes under it', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.SnapshotCollections(),
      });

      scene
        .loaded('collections', {
          collections: [WINTER, SUMMER],
        })
        .loaded('collections', {
          collections: [WINTER],
        })
        .childEmit(SnapshotCollectionCreate, 'create-none', MAKE_AUTUMN_REQUEST)
        .resolve(saving(MAKE_AUTUMN), failedSaving(MAKE_AUTUMN, 'Studio could not make the collection'))
        .sent(ToastProvider, choiceFailureToast('Studio could not make the collection'))
        .childEmit(SnapshotCollectionCreate, 'create-none', MAKE_AUTUMN_REQUEST)
        .resolve(saving(MAKE_AUTUMN), saved(MAKE_AUTUMN));
    });
  });

  it.effect('tells in a toast why a collection could not be made', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.SnapshotCollections(),
      });

      scene
        .childEmit(SnapshotCollectionCreate, 'create-none', MAKE_AUTUMN_REQUEST)
        .resolve(saving(MAKE_AUTUMN), failedSaving(MAKE_AUTUMN, 'Name the collection in 1 to 80 characters'))
        .sent(ToastProvider, choiceFailureToast('Name the collection in 1 to 80 characters'));
    });
  });

  describe('from the lightbox of a snapshot of the gallery', () => {
    it.effect('puts the snapshot in a collection it is not in', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: GALLERY_AT_ADA,
        });

        scene
          .loaded('snapshots', [PAGE])
          .loaded('collections', {
            collections: [SUMMER],
          })
          .childEmit(SnapshotLightbox, '/snapshots', TOGGLE_SUMMER)
          .expectExact(saving(ADA_IN_SUMMER))
          .resolve(saving(ADA_IN_SUMMER), saved(ADA_IN_SUMMER));
      });
    });

    it.effect('takes the snapshot out of a collection that holds it', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: GALLERY_AT_ADA,
        });

        scene
          .loaded('snapshots', [PAGE])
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
          .childEmit(SnapshotLightbox, '/snapshots', TOGGLE_SUMMER)
          .expectExact(saving(ADA_OUT_OF_SUMMER))
          .resolve(saving(ADA_OUT_OF_SUMMER), saved(ADA_OUT_OF_SUMMER));
      });
    });

    it.effect('asks for nothing when the gallery holds no record of the snapshot to put in a collection', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: GALLERY_AT_ADA,
        });

        scene
          .loaded('snapshots', [
            {
              ...PAGE,
              snapshots: [BEN],
            },
          ])
          .loaded('collections', {
            collections: [SUMMER],
          })
          .childEmit(SnapshotLightbox, '/snapshots', TOGGLE_SUMMER)
          .expectNone();
      });
    });
  });
});
