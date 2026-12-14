// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/views';
import { Array, Effect, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListSnapshotCollections } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { SnapshotCollections } from '#src/features/snapshots/ui/snapshot-collections/snapshot-collections.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { failedFirstLoad, failedRefetchOf } from '#tests/helpers/failed-refetch.ts';
import { SUMMER, WINTER } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * The collections drawn for a result of their query.
 */
const renderedCollections = (result: AsyncResult.AsyncResult<typeof ListSnapshotCollections.success.Type, CallFailure>) => {
  return renderedSendingView((h, sent) => {
    return SnapshotCollections(h, {
      onRequest: () => {
        return sent('request');
      },
      onRetry: sent('retry'),
      props: {
        lastCreatedId: Option.none(),
        result,
      },
    });
  });
};

/**
 * The names of the collections a view lists.
 */
const listedNames = (view: Element) => {
  return Array.map(Array.fromIterable(view.querySelectorAll('li a span span:first-child')), (name) => {
    return name.textContent;
  });
};

layer(TestHost.layer())('Snapshot collections', (it) => {
  it.effect('announces the load and lists nothing while the collections load', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCollections(AsyncResult.initial(true));

      assert.deepStrictEqual([view.querySelector('output:not([data-testid])')?.textContent, listedNames(view)], ['Loading collections', []]);
    });
  });

  it.effect('keeps the collections live and announces nothing after a refetch fails', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCollections(
        failedRefetchOf({
          collections: [SUMMER, WINTER],
        }),
      );

      assert.deepStrictEqual([listedNames(view), view.querySelector('[inert]'), view.querySelector('output:not([data-testid])')?.textContent], [['Summer streets', 'Winter lights'], null, '']);
    });
  });

  it.effect('offers to try again when the first load fails', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCollections(failedFirstLoad());

      assert.strictEqual(view.querySelector('#failure-state button')?.textContent, 'Try again');
    });
  });
});
