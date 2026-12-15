// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { renderedSendingView } from '@microeinhundert/test-kit/views';
import { Effect } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { ResultRegion } from '#src/shared/ui/result-region.ts';

/**
 * The listing as a region draws it for a query's result.
 */
const renderedListing = (result: AsyncResult.AsyncResult<string, StreamFailure>) => {
  return renderedSendingView((h, sent) => {
    return h.main.children(
      ResultRegion(h, {
        onRetry: sent('retry'),
        props: {
          label: 'Loading the listing',
          result,
        },
        view: (value) => {
          return [h.p.children(value)];
        },
      }),
    );
  });
};

layer(TestHost.layer())('Result region', (it) => {
  it.effect('is busy while a query that holds nothing loads, and shows no content', () => {
    return Effect.gen(function* () {
      const view = yield* renderedListing(AsyncResult.initial(true));

      assert.strictEqual(view.querySelector('[aria-busy]')?.getAttribute('aria-busy'), 'true');
      assert.isNull(view.querySelector('p'));
    });
  });

  it.effect('is busy while a query that holds a value fetches it again, with the content still shown and live', () => {
    return Effect.gen(function* () {
      const view = yield* renderedListing(
        AsyncResult.success('Summer', {
          waiting: true,
        }),
      );

      const region = view.querySelector('[aria-busy]');

      assert.strictEqual(region?.getAttribute('aria-busy'), 'true');
      assert.strictEqual(view.querySelector('p')?.textContent, 'Summer');
      assert.isNull(view.querySelector('p')?.closest('[inert]'));
    });
  });

  it.effect('is not busy once the query holds its value and fetches nothing', () => {
    return Effect.gen(function* () {
      const view = yield* renderedListing(AsyncResult.success('Summer'));

      assert.isNull(view.querySelector('[aria-busy]'));
      assert.strictEqual(view.querySelector('p')?.textContent, 'Summer');
    });
  });
});
