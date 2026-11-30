// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { Effect } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The first page of the gallery: Photo 1, and the cursor of a next page.
 */
const FIRST_PAGE = {
  nextCursor: SnapshotCursorSchema.make('second'),
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2021-11-28')],
};

/**
 * A second page that lists Photo 1 again beside Photo 2, and the cursor of a third page.
 */
const SECOND_PAGE = {
  nextCursor: SnapshotCursorSchema.make('third'),
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2021-11-28'), commonsSnapshotTakenOn(2, '2024-06-02')],
};

/**
 * The last page of the gallery.
 */
const THIRD_PAGE = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(3, '2023-01-15')],
};

/**
 * The page's control that loads the next page.
 */
const SHOW_MORE = HtmlLocator.role('button', {
  name: 'Show more',
});

/**
 * The tile of a snapshot, by its title.
 */
const tileOf = (title: string) => {
  return HtmlLocator.role('button', {
    name: `Open ${title}`,
  });
};

describe('Snapshots page paging', () => {
  it.effect('shows a snapshot that a later page repeats once', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots(),
      });

      scene.loaded('snapshots', [FIRST_PAGE]).click(SHOW_MORE).loadedMore('snapshots', SECOND_PAGE).expect(tileOf('Photo 1')).toHaveCount(1).expect(tileOf('Photo 2')).toHaveCount(1);
    });
  });

  it.effect('goes on from the cursor of the last page after a repeated snapshot, and ends there', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots(),
      });

      scene
        .loaded('snapshots', [FIRST_PAGE])
        .click(SHOW_MORE)
        .loadedMore('snapshots', SECOND_PAGE)
        .click(SHOW_MORE)
        .loadedMore('snapshots', THIRD_PAGE)
        .expect(tileOf('Photo 3'))
        .toHaveCount(1)
        .expect(tileOf('Photo 1'))
        .toHaveCount(1)
        .expect(SHOW_MORE)
        .toBeAbsent();
    });
  });
});
