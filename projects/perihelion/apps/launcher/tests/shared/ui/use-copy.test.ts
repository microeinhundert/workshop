// @vitest-environment happy-dom

import { getActiveResourcesInfo } from 'node:process';

import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { CopyButton } from '#src/shared/ui/copy-button.tsx';
import { settled } from '#tests/helpers/shown-position.ts';

/**
 * How many timers wait now.
 */
const waiting = Effect.sync(() => {
  return Array.countBy(getActiveResourcesInfo(), (resource) => {
    return resource === 'Timeout';
  });
});

/**
 * Shows a button and presses it, whose text is on the clipboard only when the
 * test says so: gives what says so, and what takes the button away.
 */
const pressed = Effect.gen(function* () {
  const { promise, resolve } = Promise.withResolvers<void>();
  const place = document.createElement('div');
  const root = createRoot(place);

  flushSync(() => {
    root.render(
      createElement(CopyButton, {
        copy: () => {
          return promise;
        },
        text: 'Launcher 0.1.0',
      }),
    );
  });
  place.querySelector('button')?.click();
  yield* settled;

  return {
    copied: Effect.andThen(Effect.sync(resolve), settled),
    leave: Effect.sync(() => {
      root.unmount();
    }),
  };
});

describe('useCopy', () => {
  it.live('says for a while what became of a press, and waits for nothing once the button is gone', () => {
    return Effect.gen(function* () {
      const { copied, leave } = yield* pressed;
      const before = yield* waiting;

      yield* copied;

      const whileSaid = yield* waiting;

      yield* leave;

      const after = yield* waiting;

      assert.deepStrictEqual([whileSaid - before, after - before], [1, 0]);
    });
  });

  it.live('starts no wait where the button goes away before the text is on the clipboard', () => {
    return Effect.gen(function* () {
      const { copied, leave } = yield* pressed;
      const before = yield* waiting;

      yield* leave;
      yield* copied;

      const after = yield* waiting;

      assert.strictEqual(after, before);
    });
  });
});
