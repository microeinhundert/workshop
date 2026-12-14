// @vitest-environment happy-dom

import type { Query } from '@effect/ui';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/views';
import { Data, Effect, Predicate } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { type GalleryResult, SnapshotGallery } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { DEFAULT_SNAPSHOT_QUERY } from '#src/shared/model/snapshot-query.ts';
import { failedFirstLoad, failedRefetchOf } from '#tests/helpers/failed-refetch.ts';
import { ADA, BEN, PAGE } from '#tests/helpers/snapshot-choice-fixtures.ts';

/**
 * The next page of a search that has none.
 */
const NO_MORE = Data.taggedEnum<Query.More<never>>().End();

/**
 * The gallery drawn for a result of its search.
 */
const renderedGallery = (result: GalleryResult) => {
  return renderedSendingView((h, sent) => {
    return SnapshotGallery(h, {
      onFavorite: () => {
        return sent('favorite');
      },
      onOpen: () => {
        return sent('open');
      },
      onReject: () => {
        return sent('reject');
      },
      onRequestMore: sent('more'),
      onRetry: sent('retry'),
      props: {
        favoriteIds: [],
        query: DEFAULT_SNAPSHOT_QUERY,
        rejectedIds: [],
        result,
      },
    });
  });
};

/**
 * What the loading region of a view announces.
 */
const announced = (view: Element) => {
  return view.querySelector('output:not([data-testid])')?.textContent;
};

layer(TestHost.layer())('Snapshot gallery', (it) => {
  it.effect('announces the load while the first page loads', () => {
    return Effect.gen(function* () {
      const view = yield* renderedGallery(AsyncResult.initial(true));

      assert.deepStrictEqual([announced(view), view.querySelectorAll('img').length], ['Loading snapshots', 0]);
    });
  });

  it.effect('keeps the snapshots live and announces nothing after a refetch fails', () => {
    return Effect.gen(function* () {
      const view = yield* renderedGallery(
        failedRefetchOf({
          items: [ADA, BEN],
          more: NO_MORE,
          pages: [PAGE],
        }),
      );

      assert.deepStrictEqual([Predicate.isNotNull(view.querySelector('img')), view.querySelector('[inert]'), announced(view)], [true, null, '']);
    });
  });

  it.effect('offers to try again when the first page fails', () => {
    return Effect.gen(function* () {
      const view = yield* renderedGallery(failedFirstLoad());

      assert.strictEqual(view.querySelector('#failure-state button')?.textContent, 'Try again');
    });
  });
});
