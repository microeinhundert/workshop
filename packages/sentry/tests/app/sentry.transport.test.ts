import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { captureException, captureMessage, flush } from '#src/app/sentry.ts';
import { runWithSentry, sentText } from '#tests/helpers/recording-sentry.ts';

/**
 * Two errors captured one after the other, the second once the first was answered.
 */
const twoErrors = Effect.gen(function* () {
  yield* captureException(new TypeError('first'));
  yield* flush(Duration.seconds(1));
  yield* captureException(new TypeError('second'));
});

describe('the transport', () => {
  it.effect('drops the errors of a category Sentry rate-limits', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(
        twoErrors,
        {},
        {
          headers: {
            'x-sentry-rate-limits': '60:error:organization',
          },
          status: 429,
        },
      );

      assert.strictEqual(sent.length, 1);
    });
  });

  it.effect('keeps sending after Sentry refuses an envelope', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(
        twoErrors,
        {},
        {
          status: 500,
        },
      );

      assert.strictEqual(sent.length, 2);
    });
  });

  it.effect('keeps sending after a send fails to connect', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(twoErrors, {}, 'network');

      assert.strictEqual(sent.length, 2);
    });
  });

  it.effect('does not send its own log of a dropped envelope as a Sentry log', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(
        captureMessage('checkout started'),
        {
          enableLogs: true,
        },
        {
          status: 500,
        },
      );

      assert.isFalse(sentText(sent, 'sentry_envelope_dropped'));
    });
  });
});
