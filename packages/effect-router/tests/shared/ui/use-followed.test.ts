// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/views';
import { Effect, Schema } from 'effect';
import { createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import { useFollowed } from '#src/shared/ui/use-followed.ts';

/**
 * A component that shows what it knows of a live route.
 */
const Following = ({ url }: { readonly url: string }): ReactNode => {
  const { isLive, latest } = useFollowed(Schema.FiniteFromString, url, 0);

  return `${latest} ${isLive ? 'live' : 'lost'}`;
};

/**
 * Mounts the component for as long as the test runs, and gives the element that holds it.
 */
const mounted = Effect.fnUntraced(function* (url: string) {
  const element = document.createElement('div');

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      const root = createRoot(element);

      root.render(
        createElement(Following, {
          url,
        }),
      );

      return root;
    }),
    (root) => {
      return Effect.sync(() => {
        root.unmount();
      });
    },
  );

  return element;
});

describe('useFollowed', () => {
  it.live('shows the latest value, and keeps it once the route is lost', () => {
    return Effect.gen(function* () {
      const element = yield* mounted('data:application/x-ndjson,%221%22%0A%222%22%0A');

      yield* settled('the end of the route', () => {
        return element.textContent === '2 lost';
      });

      assert.strictEqual(element.textContent, '2 lost');
    });
  });
});
