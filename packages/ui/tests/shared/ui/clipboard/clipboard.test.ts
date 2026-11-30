// @vitest-environment happy-dom

import { assert, describe, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { Clipboard } from '#src/shared/ui/clipboard/clipboard.ts';

describe('Clipboard browser layer', () => {
  layer(Clipboard.layerBrowser)('in the browser', (it) => {
    it.effect('puts exactly the given text on the browser’s clipboard', () => {
      return Effect.gen(function* () {
        const clipboard = yield* Clipboard;

        yield* clipboard.writeText('commons:128734512');

        const written = yield* Effect.promise(() => {
          return navigator.clipboard.readText();
        });

        assert.strictEqual(written, 'commons:128734512');
      });
    });
  });
});
