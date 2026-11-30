// @vitest-environment happy-dom

import { Component, Router } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { ToastIdSchema, Toasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { DateTime, Effect } from 'effect';

import { SetSnapshotFavorite, SetSnapshotRejection } from '#src/features/snapshots/client/snapshot-choice-commands.ts';
import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The first snapshot of the gallery.
 */
const ADA = commonsSnapshotTakenOn(1, '2025-01-01');

/**
 * The second snapshot of the gallery.
 */
const BEN = commonsSnapshotTakenOn(2, '2025-01-02');

/**
 * The gallery's one page of two snapshots.
 */
const PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [ADA, BEN],
};

/**
 * The tile of a snapshot, by its title.
 */
const tileOf = (title: string) => {
  return HtmlLocator.role('button', {
    name: `Open ${title}`,
  });
};

/**
 * Ada's snapshot saved as a favorite.
 */
const ADA_SAVED = {
  licenceCheckedAt: DateTime.makeUnsafe(0),
  notes: '',
  savedAt: DateTime.makeUnsafe(0),
  snapshot: ADA,
};

/**
 * Ben's snapshot saved as a favorite after Ada's.
 */
const BEN_SAVED = {
  ...ADA_SAVED,
  savedAt: DateTime.makeUnsafe(1),
  snapshot: BEN,
};

/**
 * The toast that tells Ada's snapshot was rejected.
 */
const ADA_REJECTED = Toasts.show({
  id: ToastIdSchema.make('snapshot-rejected:commons:1'),
  message: 'Snapshot rejected',
  tone: 'undo',
});

describe('Snapshots page choices', () => {
  describe('favorites and rejections', () => {
    it.effect('favorites a snapshot with its record when F is pressed on its focused tile', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene
          .loaded('snapshots', [PAGE])
          .keydown(tileOf('Photo 1'), 'f')
          .expectExact(
            SetSnapshotFavorite.make({
              id: ADA.id,
              snapshot: ADA,
            }),
          )
          .resolve(SetSnapshotFavorite, Component.noop);
      });
    });

    it.effect('takes the favorite back when F is pressed on the tile of a favorite', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene
          .loaded('favorites', {
            favorites: [ADA_SAVED],
          })
          .loaded('snapshots', [PAGE])
          .keydown(tileOf('Photo 1'), 'f')
          .expectExact(
            SetSnapshotFavorite.make({
              id: ADA.id,
            }),
          )
          .resolve(SetSnapshotFavorite, Component.noop);
      });
    });

    it.effect('rejects a snapshot when R is pressed on its focused tile, and offers to undo it', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene
          .loaded('snapshots', [PAGE])
          .keydown(tileOf('Photo 1'), 'r')
          .expectExact(
            SetSnapshotRejection.make({
              id: ADA.id,
              isRejected: true,
            }),
          )
          .sent(ToastProvider, ADA_REJECTED)
          .resolve(SetSnapshotRejection, Component.noop);
      });
    });

    it.effect('leaves a rejected snapshot out of the gallery', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene
          .loaded('rejections', {
            ids: [ADA.id],
          })
          .loaded('snapshots', [PAGE])
          .expect(tileOf('Photo 1'))
          .toBeAbsent()
          .expect(tileOf('Photo 2'))
          .toExist();
      });
    });

    it.effect('favorites the snapshot the lightbox shows when it asks to', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots({
            search: {
              snapshot: ADA.id,
            },
          }),
        });

        scene
          .loaded('snapshots', [PAGE])
          .childEmit(SnapshotLightbox, SnapshotLightboxEvents.RequestedToggleFavorite())
          .expectExact(
            SetSnapshotFavorite.make({
              id: ADA.id,
              snapshot: ADA,
            }),
          )
          .resolve(SetSnapshotFavorite, Component.noop);
      });
    });

    it.effect('rejects the snapshot the lightbox shows and moves it to the next snapshot', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots({
            search: {
              snapshot: ADA.id,
            },
          }),
        });

        scene
          .loaded('snapshots', [PAGE])
          .childEmit(SnapshotLightbox, SnapshotLightboxEvents.RequestedReject())
          .sent(ToastProvider, ADA_REJECTED)
          .resolve(
            SetSnapshotRejection.make({
              id: ADA.id,
              isRejected: true,
            }),
            Component.noop,
          )
          .resolve(
            Router.PatchSearch.make({
              history: 'replace',
              patch: {
                snapshot: BEN.id,
              },
              route: StudioRoute.Snapshots({
                search: {
                  snapshot: ADA.id,
                },
              }),
              scroll: false,
            }),
            'navigated',
          );
      });
    });
  });

  describe('favorites page', () => {
    it.effect('lists the favorites newest first in the gallery layout', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.SnapshotFavorites(),
        });

        scene
          .loaded('favorites', {
            favorites: [BEN_SAVED, ADA_SAVED],
          })
          .expect(Locator.tag('button'))
          .toExist()
          .expect(tileOf('Photo 2'))
          .toExist()
          .expect(tileOf('Photo 1'))
          .toExist();
      });
    });

    it.effect('says how to save a snapshot while there are no favorites', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.SnapshotFavorites(),
        });

        scene.expect(Locator.text('No favorites yet. Press F on a snapshot to save it here.')).toExist();
      });
    });

    it.effect('opens the lightbox of a favorite named in its address', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.SnapshotFavorites({
            search: {
              snapshot: SnapshotIdSchema.make('commons:1'),
            },
          }),
        });

        scene
          .loaded('favorites', {
            favorites: [ADA_SAVED],
          })
          .childEmit(SnapshotLightbox, SnapshotLightboxEvents.RequestedToggleFavorite())
          .expectExact(
            SetSnapshotFavorite.make({
              id: ADA.id,
            }),
          )
          .resolve(SetSnapshotFavorite, Component.noop);
      });
    });
  });
});
