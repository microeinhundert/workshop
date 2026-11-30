// @vitest-environment happy-dom

import { Component, Router } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Effect } from 'effect';

import { SetSnapshotFavorite, SetSnapshotRejection } from '#src/features/snapshots/client/snapshot-choice-commands.ts';
import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA, ADA_REJECTED, ADA_SAVED, BEN, BEN_REJECTED, PAGE, tileOf } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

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

    it.effect('marks a tile with a star once the favorites hold its snapshot, though the gallery did not change', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene
          .loaded('snapshots', [PAGE])
          .expect(Locator.attr('data-favorite', 'true'))
          .toBeAbsent()
          .loaded('favorites', {
            favorites: [ADA_SAVED],
          })
          .expect(Locator.attr('data-favorite', 'true'))
          .toHaveCount(1);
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

    it.effect('favorites nothing when the lightbox names a snapshot the gallery does not hold', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots({
            search: {
              snapshot: SnapshotIdSchema.make('commons:99'),
            },
          }),
        });

        scene.loaded('snapshots', [PAGE]).childEmit(SnapshotLightbox, SnapshotLightboxEvents.RequestedToggleFavorite()).expectNone();
      });
    });

    it.effect('keeps the lightbox where it is when a snapshot it does not show is rejected', () => {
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
          .keydown(tileOf('Photo 2'), 'r')
          .sent(ToastProvider, BEN_REJECTED)
          .resolve(
            SetSnapshotRejection.make({
              id: BEN.id,
              isRejected: true,
            }),
            Component.noop,
          );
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
});
