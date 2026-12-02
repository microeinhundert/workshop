// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { ToastProvider } from '@effect/ui-kit';
import { describe, it } from '@effect/vitest';
import { SnapshotCursorSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-cursor.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Effect } from 'effect';

import { loadFailureToast } from '#src/features/snapshots/client/snapshot-choice-toasts.ts';
import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The first page of the gallery: Photo 1, and the cursor of a next page.
 */
const FIRST_PAGE = {
  nextCursor: SnapshotCursorSchema.make('second'),
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02')],
};

/**
 * The last page of the gallery: Photo 2.
 */
const LAST_PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(2, '2024-06-03')],
};

/**
 * The only page of a gallery that holds Photo 1.
 */
const LAST_PAGE_WITH_PHOTO_1 = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02')],
};

/**
 * The route of the page with the lightbox open at Photo 1.
 */
const OPEN_AT_PHOTO_1 = StudioRoute.Snapshots({
  search: {
    snapshot: SnapshotIdSchema.make('commons:1'),
  },
});

describe('Snapshots page lightbox paging', () => {
  it.effect('loads the next page and opens its first snapshot once it arrives', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: OPEN_AT_PHOTO_1,
      });

      scene
        .loaded('snapshots', [FIRST_PAGE])
        .childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedNext())
        .loadedMore('snapshots', LAST_PAGE)
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              snapshot: SnapshotIdSchema.make('commons:2'),
            },
            route: OPEN_AT_PHOTO_1,
            scroll: false,
          }),
          'navigated',
        );
    });
  });

  it.effect('asks for no snapshot at the last one once the gallery has no next page', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: OPEN_AT_PHOTO_1,
      });

      scene.loaded('snapshots', [LAST_PAGE_WITH_PHOTO_1]).childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedNext()).expectNone();
    });
  });

  it.effect('tells why the next page could not be loaded, and stays on the snapshot, when a page that Next asked for fails', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: OPEN_AT_PHOTO_1,
      });

      scene
        .loaded('snapshots', [FIRST_PAGE])
        .childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedNext())
        .loadMoreFailed(
          'snapshots',
          NotFoundError.make({
            message: 'The gallery is gone',
          }),
        )
        .sent(ToastProvider, loadFailureToast('The gallery is gone'));
    });
  });
});
