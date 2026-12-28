import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

import { captureException, captureMessage, flush } from '#src/app/sentry.ts';
import { markInternal } from '#src/shared/lib/sentry-internal.ts';
import { withInternalLogs } from '#tests/helpers/recorded-logs.ts';
import { holdsText, runWithSentry, type SentryAnswer } from '#tests/helpers/recording-sentry.ts';

/**
 * Two errors captured one after the other, the second once the first was answered.
 */
const twoErrors = Effect.gen(function* () {
  yield* captureException(new TypeError('first'));
  yield* flush(Duration.seconds(1));
  yield* captureException(new TypeError('second'));
});

/**
 * The deaths of a client that tell no name, by what it died with.
 */
const UNNAMED_DEFECTS: readonly {
  readonly answer: SentryAnswer;
  readonly thrown: string;
}[] = [
  {
    answer: 'unreadable-defect',
    thrown: 'a value that refuses to be looked at',
  },
  {
    answer: 'wordless-defect',
    thrown: 'an error that does not tell its message',
  },
];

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

  it.effect('ends a rate limit once its time has gone by, though the time of day was set back meanwhile', () => {
    return Effect.gen(function* () {
      yield* TestClock.adjust(Duration.hours(2));

      const { sent } = yield* runWithSentry(
        Effect.gen(function* () {
          yield* twoErrors;
          yield* TestClock.setTime(0);
          yield* TestClock.adjust(Duration.seconds(61));
          yield* captureException(new TypeError('third'));
        }),
        {},
        {
          headers: {
            'x-sentry-rate-limits': '60:error:organization',
          },
          status: 429,
        },
      );

      assert.strictEqual(sent.length, 2);
      assert.isTrue(holdsText(sent, 'third'));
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

  it.effect.each(UNNAMED_DEFECTS)('logs a send that dies with $thrown as one of no known name', ({ answer }) => {
    return Effect.gen(function* () {
      const { logged } = yield* withInternalLogs('sentry_envelope_dropped', 'defect_kind', runWithSentry(captureMessage('checkout started'), {}, answer));

      assert.deepStrictEqual(logged, ['unnamed']);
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

      assert.isTrue(holdsText(sent, 'cart_expired'));
      assert.isFalse(holdsText(sent, 'sentry_envelope_dropped'));
    });
  });
});
