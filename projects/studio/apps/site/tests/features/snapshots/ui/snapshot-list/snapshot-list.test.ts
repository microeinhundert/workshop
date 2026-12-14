// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/views';
import { Effect, Predicate } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { SnapshotList, type SnapshotListOptions } from '#src/features/snapshots/ui/snapshot-list/snapshot-list.ts';
import { failedFirstLoad, failedRefetchOf } from '#tests/helpers/failed-refetch.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';

/**
 * The favorites drawn for a result of their query, listing the snapshots the page reads from it.
 */
const renderedList = (props: Pick<SnapshotListOptions<never>['props'], 'items' | 'result'>) => {
  return renderedSendingView((h, sent) => {
    return SnapshotList(h, {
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
        ...props,
        empty: 'favorites',
        favoriteIds: [],
        label: 'Loading favorites',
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

layer(TestHost.layer())('Snapshot list', (it) => {
  it.effect('announces the load while the list loads', () => {
    return Effect.gen(function* () {
      const view = yield* renderedList({
        items: [],
        result: AsyncResult.initial(true),
      });

      assert.deepStrictEqual([announced(view), view.querySelectorAll('img').length], ['Loading favorites', 0]);
    });
  });

  it.effect('keeps the snapshots live and announces nothing after a refetch fails', () => {
    return Effect.gen(function* () {
      const view = yield* renderedList({
        items: [ADA, BEN],
        result: failedRefetchOf('held'),
      });

      assert.deepStrictEqual([Predicate.isNotNull(view.querySelector('img')), view.querySelector('[inert]'), announced(view)], [true, null, '']);
    });
  });

  it.effect('offers to try again when the first load fails', () => {
    return Effect.gen(function* () {
      const view = yield* renderedList({
        items: [],
        result: failedFirstLoad(),
      });

      assert.strictEqual(view.querySelector('#failure-state button')?.textContent, 'Try again');
    });
  });
});
