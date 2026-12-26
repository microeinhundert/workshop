// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { settled } from '@microeinhundert/test-kit/views';
import { Effect, Schema } from 'effect';
import { createElement, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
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
 * Mounts the component for as long as the test runs, and gives the element that holds it and what has it follow a
 * route.
 */
const mounted = Effect.fnUntraced(function* () {
  const element = document.createElement('div');

  const root = yield* Effect.acquireRelease(
    Effect.sync(() => {
      return createRoot(element);
    }),
    (mountedRoot) => {
      return Effect.sync(() => {
        mountedRoot.unmount();
      });
    },
  );

  return {
    element,
    follow: (url: string) => {
      flushSync(() => {
        root.render(
          createElement(Following, {
            url,
          }),
        );
      });
    },
  };
});

describe('useFollowed', () => {
  it.live('shows the latest value, and keeps it once the route is lost', () => {
    return Effect.gen(function* () {
      const { element, follow } = yield* mounted();

      follow('data:application/x-ndjson,%221%22%0A%222%22%0A');

      yield* settled('the end of the route', () => {
        return element.textContent === '2 lost';
      });

      assert.strictEqual(element.textContent, '2 lost');
    });
  });

  it.live('is not live on another route until that sends a value', () => {
    return Effect.gen(function* () {
      const { element, follow } = yield* mounted();

      follow('data:application/x-ndjson,%221%22%0A');
      const first = element.textContent;

      follow('data:application/x-ndjson,%222%22%0A');
      const second = element.textContent;

      assert.deepStrictEqual([first, second], ['0 live', '0 lost']);
    });
  });
});
