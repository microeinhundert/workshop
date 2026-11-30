import { assert, describe, it } from '@effect/vitest';
import { scriptedOperation } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Effect, MutableRef, Option } from 'effect';

import { ClipboardRefused } from '#src/shared/model/clipboard-failures.ts';
import { copyToClipboard } from '#src/shared/ui/clipboard/clipboard.ts';

describe('copyToClipboard', () => {
  it.effect('writes exactly the given text', () => {
    return Effect.gen(function* () {
      const writeText = scriptedOperation((_text: string) => {
        return Promise.resolve();
      });

      yield* copyToClipboard(
        'commons:128734512',
        Option.some({
          writeText: writeText.run,
        }),
      );

      assert.deepStrictEqual(MutableRef.get(writeText.calls), [['commons:128734512']]);
    });
  });

  it.effect('fails as refused when the browser denies the write', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        copyToClipboard(
          'commons:1',
          Option.some({
            writeText: () => {
              return Promise.reject(new DOMException('denied', 'NotAllowedError'));
            },
          }),
        ),
      );

      assert.instanceOf(failure, ClipboardRefused);
    });
  });

  it.effect('fails as refused when the page has no clipboard', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(copyToClipboard('commons:1', Option.none()));

      assert.instanceOf(failure, ClipboardRefused);
    });
  });
});
