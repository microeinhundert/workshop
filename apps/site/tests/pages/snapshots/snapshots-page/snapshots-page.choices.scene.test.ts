// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { ToastIdSchema, Toasts } from '@microeinhundert/studio-ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Effect } from 'effect';

import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA, ADA_ASSESSMENT, ADA_FAVORITE, ADA_REJECTED, ADA_REJECTION, ADA_SAVED, ADA_UNFAVORITE, BEN, BEN_REJECTED, BEN_REJECTION, failedSaving, PAGE, readingTime, readTime, saved, saving } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { tileOf } from '#tests/helpers/snapshot-tile-locator.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The event of the lightbox that asks the page to save Ada's rating and notes.
 */
const ASK_TO_SAVE_ASSESSMENT = SnapshotLightboxEvents.RequestedSaveAssessment({
  notes: 'Wide pavement',
  rating: 4,
});

describe('Snapshots page choices', () => {
  describe('favorites and rejections', () => {
    it.effect('favorites a snapshot with its record when F is pressed on its focused tile', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene.loaded('snapshots', [PAGE]).keydown(tileOf('Photo 1'), 'f').expectExact(saving(ADA_FAVORITE)).resolve(saving(ADA_FAVORITE), saved(ADA_FAVORITE));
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
          .expectExact(saving(ADA_UNFAVORITE))
          .resolve(saving(ADA_UNFAVORITE), saved(ADA_UNFAVORITE));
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
          .expectExact(readingTime(ADA_REJECTION))
          .resolve(readingTime(ADA_REJECTION), readTime(ADA_REJECTION))
          .resolve(saving(ADA_REJECTION), saved(ADA_REJECTION))
          .sent(ToastProvider, ADA_REJECTED);
      });
    });

    it.effect('tells that a favorite could not be saved, in a toast', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene
          .loaded('snapshots', [PAGE])
          .keydown(tileOf('Photo 1'), 'f')
          .resolve(saving(ADA_FAVORITE), failedSaving(ADA_FAVORITE, 'Studio could not save the favorite'))
          .sent(
            ToastProvider,
            Toasts.show({
              id: ToastIdSchema.make('snapshot-choice-failure'),
              message: 'Studio could not save the favorite',
              tone: 'failure',
            }),
          );
      });
    });

    it.effect('tells that a favorite past the most a person keeps was refused, in a toast, and refetches the favorites', () => {
      return Effect.gen(function* () {
        const refusal = 'You can keep at most 500 favorites: take one back to save another';

        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene
          .loaded('snapshots', [PAGE])
          .keydown(tileOf('Photo 1'), 'f')
          .resolve(saving(ADA_FAVORITE), failedSaving(ADA_FAVORITE, refusal))
          .sent(
            ToastProvider,
            Toasts.show({
              id: ToastIdSchema.make('snapshot-choice-failure'),
              message: refusal,
              tone: 'failure',
            }),
          );
      });
    });

    it.effect('offers no undo for a rejection that could not be saved', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots(),
        });

        scene
          .loaded('snapshots', [PAGE])
          .keydown(tileOf('Photo 1'), 'r')
          .resolve(readingTime(ADA_REJECTION), readTime(ADA_REJECTION))
          .resolve(saving(ADA_REJECTION), failedSaving(ADA_REJECTION, 'Studio could not reject the snapshot'))
          .sent(
            ToastProvider,
            Toasts.show({
              id: ToastIdSchema.make('snapshot-choice-failure'),
              message: 'Studio could not reject the snapshot',
              tone: 'failure',
            }),
          );
      });
    });

    it.effect('saves the rating and notes the lightbox asks to save', () => {
      return Effect.gen(function* () {
        const scene = yield* snapshotsPageScene({
          route: StudioRoute.Snapshots({
            search: {
              snapshot: ADA.id,
            },
          }),
        });

        scene.loaded('snapshots', [PAGE]).childEmit(SnapshotLightbox, '/snapshots', ASK_TO_SAVE_ASSESSMENT).resolve(saving(ADA_ASSESSMENT), saved(ADA_ASSESSMENT));
      });
    });

    it.effect('reads the time of a rejection at once while a save of a rating still runs', () => {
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
          .childEmit(SnapshotLightbox, '/snapshots', ASK_TO_SAVE_ASSESSMENT)
          .keydown(tileOf('Photo 2'), 'r')
          .expectExact(saving(ADA_ASSESSMENT), readingTime(BEN_REJECTION))
          .resolve(readingTime(BEN_REJECTION), readTime(BEN_REJECTION))
          .resolve(saving(ADA_ASSESSMENT), saved(ADA_ASSESSMENT))
          .resolve(saving(BEN_REJECTION), saved(BEN_REJECTION))
          .sent(ToastProvider, BEN_REJECTED);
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

        scene.loaded('snapshots', [PAGE]).childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedToggleFavorite()).expectExact(saving(ADA_FAVORITE)).resolve(saving(ADA_FAVORITE), saved(ADA_FAVORITE));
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

        scene.loaded('snapshots', [PAGE]).childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedToggleFavorite()).expectNone();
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

        scene.loaded('snapshots', [PAGE]).keydown(tileOf('Photo 2'), 'r').resolve(readingTime(BEN_REJECTION), readTime(BEN_REJECTION)).resolve(saving(BEN_REJECTION), saved(BEN_REJECTION)).sent(ToastProvider, BEN_REJECTED);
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
          .childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedReject())
          .resolve(readingTime(ADA_REJECTION), readTime(ADA_REJECTION))
          .resolve(saving(ADA_REJECTION), saved(ADA_REJECTION))
          .sent(ToastProvider, ADA_REJECTED)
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
