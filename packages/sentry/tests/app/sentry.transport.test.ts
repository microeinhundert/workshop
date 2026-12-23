import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { captureException, captureMessage, flush } from '#src/app/sentry.ts';
import { markInternal } from '#src/shared/lib/sentry-internal.ts';
import { withInternalLogs } from '#tests/helpers/recorded-logs.ts';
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

  it.effect('logs a refused envelope with the status Sentry answered', () => {
    return Effect.gen(function* () {
      const { logged } = yield* withInternalLogs(
        'sentry_envelope_dropped',
        'reason',
        runWithSentry(
          captureMessage('checkout started'),
          {},
          {
            status: 500,
          },
        ),
      );

      assert.deepStrictEqual(logged, ['status_500']);
    });
  });

  it.effect('logs an envelope that failed to reach Sentry as a failed send', () => {
    return Effect.gen(function* () {
      const { logged } = yield* withInternalLogs('sentry_envelope_dropped', 'reason', runWithSentry(captureMessage('checkout started'), {}, 'network'));

      assert.deepStrictEqual(logged, ['send_failed']);
    });
  });

  it.effect('logs a send that dies with the kind of its defect only, never its message', () => {
    return Effect.gen(function* () {
      const { logged } = yield* withInternalLogs('sentry_envelope_dropped', 'defect_kind', runWithSentry(captureMessage('checkout started'), {}, 'defect'));

      assert.deepStrictEqual(logged, ['RangeError']);
    });
  });

  it.effect('logs a send that dies with a value that refuses to be looked at', () => {
    return Effect.gen(function* () {
      const { logged } = yield* withInternalLogs('sentry_envelope_dropped', 'defect_kind', runWithSentry(captureMessage('checkout started'), {}, 'unreadable-defect'));

      assert.deepStrictEqual(logged, ['non-error']);
    });
  });

  it.effect('keeps sending after a send fails to connect', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(twoErrors, {}, 'network');

      assert.strictEqual(sent.length, 2);
    });
  });

  it.effect('does not send a log the package writes about itself as a Sentry log', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(Effect.logWarning('sentry_envelope_dropped').pipe(markInternal, Effect.andThen(Effect.logWarning('cart_expired'))), {
        enableLogs: true,
      });

      assert.isTrue(sentText(sent, 'cart_expired'));
      assert.isFalse(sentText(sent, 'sentry_envelope_dropped'));
    });
  });
});
