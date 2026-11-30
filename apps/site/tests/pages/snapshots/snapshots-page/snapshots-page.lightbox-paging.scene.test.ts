// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { describe, it } from '@effect/vitest';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Effect } from 'effect';

import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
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
});
