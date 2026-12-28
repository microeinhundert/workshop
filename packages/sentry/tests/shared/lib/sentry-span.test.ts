import { assert, describe, it } from '@effect/vitest';
import { assertNone } from '@effect/vitest/utils';
import { Effect, MutableRef } from 'effect';

import { isTransactionSpan } from '#src/shared/lib/sentry-span.ts';
import { holdsText, runWithSentry } from '#tests/helpers/recording-sentry.ts';

describe('the spans of a transaction', () => {
  it.effect('are held nowhere where they end after their root, as those of work that runs on', () => {
    return Effect.gen(function* () {
      const { sent, value: root } = yield* runWithSentry(
        Effect.gen(function* () {
          const ended = yield* Effect.currentSpan.pipe(Effect.withSpan('start'));

          yield* Effect.void.pipe(Effect.withSpan('follow'), Effect.withParentSpan(ended));

          return ended;
        }),
        {
          tracesSampleRate: 1,
        },
      );

      assert.isTrue(isTransactionSpan(root));
      assert.isTrue(holdsText(sent, '"transaction":"start"'));
      assert.isFalse(holdsText(sent, 'follow'));

      if (isTransactionSpan(root)) {
        assertNone(MutableRef.get(root.transaction.children));
      }
    });
  });
});
