import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, pipe, String } from 'effect';

import { captureMessage, traceHeaders } from '#src/app/sentry.ts';
import { countOf, holdsText, runWithSentry } from '#tests/helpers/recording-sentry.ts';

/**
 * What a program reports, and hands on, in work it does not trace.
 */
const untraced = Effect.gen(function* () {
  yield* captureMessage('checkout started');
  yield* Effect.logInfo('cart_opened');

  return yield* traceHeaders;
}).pipe(Effect.withSpan('poll'), Effect.withTracerEnabled(false));

describe('work a program does not trace', () => {
  it.effect('is reported in a trace of real ids, and is no transaction', () => {
    return Effect.gen(function* () {
      const { sent, value } = yield* runWithSentry(untraced, {
        enableLogs: true,
        tracesSampleRate: 1,
      });

      assert.isTrue(holdsText(sent, 'checkout started'));
      assert.isTrue(holdsText(sent, 'cart_opened'));
      assert.strictEqual(countOf(sent, 'noop'), 0);
      assert.strictEqual(countOf(sent, '"type":"transaction"'), 0);
      assert.isTrue(Option.isNone(value));
    });
  });

  it.effect('belongs to the span it runs in', () => {
    return Effect.gen(function* () {
      const { value } = yield* runWithSentry(
        Effect.gen(function* () {
          const span = yield* Effect.currentSpan;
          const headers = yield* Effect.flatMap(untraced, Effect.fromOption);

          return pipe(headers.sentryTrace, String.includes(`${span.traceId}-${span.spanId}`));
        }).pipe(Effect.withSpan('checkout')),
        {
          tracesSampleRate: 1,
        },
      );

      assert.isTrue(value);
    });
  });
});
