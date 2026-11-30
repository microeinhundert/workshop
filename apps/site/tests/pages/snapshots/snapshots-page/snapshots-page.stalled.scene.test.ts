// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { ProviderRateLimited } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { ProviderStatusSchema, type SnapshotPage } from '@studio/image-search/shared/model/snapshot-page.ts';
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
 * The page after it, which stalled: Openverse asked to wait, so it took nothing and carries the cursor it was given.
 */
const STALLED_PAGE: SnapshotPage = {
  nextCursor: SnapshotCursorSchema.make('second'),
  scan: {
    ...CLEAN_SCAN,
    providers: [
      {
        provider: 'openverse',
        status: ProviderStatusSchema.cases.Failed.make({
          message: 'Openverse asked to slow down; try again shortly',
          reason: ProviderRateLimited.make({
            retryAfter: 30,
          }),
        }),
      },
    ],
    stalled: true,
  },
  snapshots: [],
};

/**
 * The page's control that loads the next page.
 */
const SHOW_MORE = HtmlLocator.role('button', {
  name: 'Show more',
});

/**
 * The page's control that asks again after a page stalled.
 */
const TRY_AGAIN = HtmlLocator.role('button', {
  name: 'Try again',
});

/**
 * The tile of a snapshot, by its title.
 */
const tileOf = (title: string) => {
  return HtmlLocator.role('button', {
    name: `Open ${title}`,
  });
};

describe('Snapshots page when a provider did not answer', () => {
  it.effect('offers no next page after a stalled one, names the provider and how long it asked to wait, and offers to try again', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots(),
      });

      scene
        .loaded('snapshots', [FIRST_PAGE])
        .click(SHOW_MORE)
        .loadedMore('snapshots', STALLED_PAGE)
        .expect(SHOW_MORE)
        .toBeAbsent()
        .expect(TRY_AGAIN)
        .toExist()
        .expect(
          HtmlLocator.role('list', {
            name: 'Providers that could not answer',
          }),
        )
        .toHaveText('Openverse asked to slow down; try again shortly (it asked to wait 30 s)')
        .expect(tileOf('Photo 1'))
        .toHaveCount(1);
    });
  });

  it.effect('asks the search again from its first page when Try again is pressed', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots(),
      });

      scene.loaded('snapshots', [FIRST_PAGE]).click(SHOW_MORE).loadedMore('snapshots', STALLED_PAGE).click(TRY_AGAIN).loaded('snapshots', [FIRST_PAGE]).expect(TRY_AGAIN).toBeAbsent().expect(SHOW_MORE).toExist();
    });
  });
});
