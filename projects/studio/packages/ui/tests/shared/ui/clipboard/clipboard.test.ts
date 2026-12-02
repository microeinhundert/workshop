// @vitest-environment happy-dom

import { assert, describe, layer } from '@effect/vitest';
import { Cause, Effect, Function } from 'effect';

import { ClipboardRefused } from '#src/shared/model/clipboard-failures.ts';
import { Clipboard } from '#src/shared/ui/clipboard/clipboard.ts';

/**
 * The denial a browser gives a page that may not write to the clipboard.
 */
const DENIAL = new DOMException('Write permission denied.', 'NotAllowedError');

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

  layer(Clipboard.layerFrom(Function.constUndefined))('on a page with no clipboard', (it) => {
    it.effect('refuses the write, with the missing clipboard as the cause', () => {
      return Effect.gen(function* () {
        const clipboard = yield* Clipboard;

        const refusal = yield* Effect.flip(clipboard.writeText('commons:1'));

        assert.instanceOf(refusal, ClipboardRefused);
        assert.isTrue(Cause.isNoSuchElementError(refusal.cause));
      });
    });
  });

  layer(
    Clipboard.layerFrom(
      Function.constant({
        writeText: () => {
          return Promise.reject(DENIAL);
        },
      }),
    ),
  )('in a browser that denies the write', (it) => {
    it.effect('refuses the write, with the denial as the cause', () => {
      return Effect.gen(function* () {
        const clipboard = yield* Clipboard;

        const refusal = yield* Effect.flip(clipboard.writeText('commons:1'));

        assert.instanceOf(refusal, ClipboardRefused);
        assert.strictEqual(refusal.cause, DENIAL);
      });
    });
  });
});
