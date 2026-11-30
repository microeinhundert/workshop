// @vitest-environment happy-dom

import { ToastProvider } from '@effect/ui-kit';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { ToastIdSchema, Toasts } from '@studio/ui/shared/ui/studio-toasts/studio-toasts.ts';
import { Effect, Predicate } from 'effect';

import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { CopySnapshotId, SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The gallery's only page: two snapshots, in order.
 */
const GALLERY = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02'), commonsSnapshotTakenOn(2, '2024-06-03')],
};

/**
 * The route of the page whose address names the given text as its snapshot, or none.
 */
const routeNaming = (snapshot: string | undefined) => {
  if (Predicate.isUndefined(snapshot)) {
    return StudioRoute.Snapshots();
  }

  return StudioRoute.Snapshots({
    search: {
      snapshot,
    },
  });
};

/**
 * The command that copies the ID of the Commons snapshot of a page id.
 */
const copying = (pageId: number) => {
  return CopySnapshotId.make({
    id: SnapshotIdSchema.make(`commons:${pageId}`),
  });
};

/**
 * The toast the page shows for the last copy of an ID.
 */
const COPY_TOAST = ToastIdSchema.make('snapshot-id-copy');

describe('Snapshots page copy of a snapshot ID', () => {
  it.effect('copies the ID of the tile whose Copy ID button is pressed, and confirms it with a toast', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: routeNaming(undefined),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .click(
          HtmlLocator.role('button', {
            name: 'Copy ID of Photo 2',
          }),
        )
        .resolve(copying(2), SnapshotsPageMessage.SucceededCopySnapshotId())
        .sent(
          ToastProvider,
          Toasts.show({
            id: COPY_TOAST,
            message: 'Snapshot ID copied',
            tone: 'success',
          }),
        );
    });
  });

  it.effect('tells the person to copy it by hand when the browser refuses the copy', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: routeNaming(undefined),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .click(
          HtmlLocator.role('button', {
            name: 'Copy ID of Photo 1',
          }),
        )
        .resolve(copying(1), SnapshotsPageMessage.FailedCopySnapshotId())
        .sent(
          ToastProvider,
          Toasts.show({
            id: COPY_TOAST,
            message: 'The ID could not be copied. Select it and copy it by hand.',
            tone: 'failure',
          }),
        );
    });
  });

  it.effect('copies the ID of the snapshot the lightbox shows when the lightbox asks for it', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: routeNaming('commons:2'),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .childEmit(SnapshotLightbox, SnapshotLightboxEvents.RequestedCopyId())
        .resolve(copying(2), SnapshotsPageMessage.SucceededCopySnapshotId())
        .sent(
          ToastProvider,
          Toasts.show({
            id: COPY_TOAST,
            message: 'Snapshot ID copied',
            tone: 'success',
          }),
        );
    });
  });

  it.effect('copies nothing when the lightbox asks for a copy while the address names no snapshot', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: routeNaming(undefined),
      });

      scene.loaded('snapshots', [GALLERY]).childEmit(SnapshotLightbox, SnapshotLightboxEvents.RequestedCopyId()).expectNone();
    });
  });

  it.effect('shows the lightbox of a pasted ID the gallery does not hold, whatever space surrounds it', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: routeNaming(' commons:99 '),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .childEmit(SnapshotLightbox, SnapshotLightboxEvents.RequestedCopyId())
        .resolve(copying(99), SnapshotsPageMessage.SucceededCopySnapshotId())
        .sent(
          ToastProvider,
          Toasts.show({
            id: COPY_TOAST,
            message: 'Snapshot ID copied',
            tone: 'success',
          }),
        );
    });
  });

  it.effect('tells the person that a malformed ID is no snapshot ID, and shows no snapshot to copy', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: routeNaming('not-an-id'),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .expect(HtmlLocator.role('alert'))
        .toHaveText('“not-an-id” is not a snapshot ID. An ID reads commons:128734512 or openverse: and a UUID; copy one from a snapshot with Copy ID.')
        .childEmit(SnapshotLightbox, SnapshotLightboxEvents.RequestedCopyId())
        .expectNone();
    });
  });
});
