// @vitest-environment happy-dom

import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Effect } from 'effect';

import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA_FAVORITE, ADA_SAVED, ADA_UNFAVORITE, BEN_SAVED, saved, saving } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { tileOf } from '#tests/helpers/snapshot-tile-locator.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

describe('Snapshots page favorites page', () => {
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
        .childEmit(SnapshotLightbox, '/snapshots/favorites', SnapshotLightboxEvents.RequestedToggleFavorite())
        .expectExact(saving(ADA_UNFAVORITE))
        .resolve(saving(ADA_UNFAVORITE), saved(ADA_UNFAVORITE));
    });
  });

  it.effect('keeps the lightbox usable for a favorite taken back, so it can be saved again', () => {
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
        .childEmit(SnapshotLightbox, '/snapshots/favorites', SnapshotLightboxEvents.RequestedToggleFavorite())
        .resolve(saving(ADA_UNFAVORITE), saved(ADA_UNFAVORITE))
        .loaded('favorites', {
          favorites: [],
        })
        .childEmit(SnapshotLightbox, '/snapshots/favorites', SnapshotLightboxEvents.RequestedToggleFavorite())
        .expectExact(saving(ADA_FAVORITE))
        .resolve(saving(ADA_FAVORITE), saved(ADA_FAVORITE));
    });
  });
});
