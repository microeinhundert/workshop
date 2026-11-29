// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { placedServerMarkup } from '#src/features/views/lib/server-markup.ts';

describe('Server markup', () => {
  it.effect('places the markup in the document for the scope and removes it after', () => {
    return Effect.gen(function* () {
      const element = yield* placedServerMarkup('<p id="placed">Server</p>').pipe(Effect.scoped);

      const placed = yield* Effect.scoped(
        Effect.map(placedServerMarkup('<p id="kept">Server</p>'), () => {
          return document.querySelector('#kept')?.textContent;
        }),
      );

      assert.strictEqual(element.querySelector('#placed')?.textContent, 'Server');
      assert.isFalse(element.isConnected);
      assert.strictEqual(placed, 'Server');
    });
  });
});
