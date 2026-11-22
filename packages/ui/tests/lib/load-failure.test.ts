// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { renderScoped, settled } from '@studio/test-kit/component-views.ts';
import { Duration, Effect } from 'effect';
import { createElement, type Handle } from 'remix/component';

import { useLoadFailure } from '#src/lib/load-failure.ts';

/**
 * A picture that is tried again without waiting, and the note it shows once its retries are spent.
 */
const PictureProbe = (handle: Handle) => {
  const { failed, markFailed, retrying } = useLoadFailure(handle, {
    retryDelay: () => {
      return Duration.zero;
    },
  });

  return () => {
    if (failed()) {
      return createElement('p', {}, 'Unavailable');
    }

    if (retrying()) {
      return createElement('span');
    }

    return createElement('img', {
      mix: markFailed,
    });
  };
};

describe('Load failure', () => {
  it.live('replaces an element that failed to load so the browser requests it again', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(createElement(PictureProbe));
      const failed = view.$('img');

      yield* Effect.promise(() => {
        return view.act(() => {
          failed?.dispatchEvent(new Event('error'));
        });
      });

      yield* settled(() => {
        return view.$('img') !== failed && view.$('img') !== null;
      });

      assert.isNotNull(view.$('img'));
      assert.notStrictEqual(view.$('img'), failed);
    });
  });

  it.live('reports the failure once the retries are spent', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(createElement(PictureProbe));

      for (const _attempt of [1, 2, 3, 4]) {
        yield* Effect.promise(() => {
          return view.act(() => {
            view.$('img')?.dispatchEvent(new Event('error'));
          });
        });

        yield* Effect.sleep('20 millis');
      }

      yield* settled(() => {
        return view.$('p') !== null;
      });

      assert.strictEqual(view.$('p')?.textContent, 'Unavailable');
    });
  });
});
