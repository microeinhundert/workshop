import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { captureMessage } from '#src/app/sentry.ts';
import { withInternalLogs } from '#tests/helpers/recorded-logs.ts';
import { countOf, runWithSentry, sentText } from '#tests/helpers/recording-sentry.ts';

describe('the logger', () => {
  it.effect('sends the logs as Sentry logs with enableLogs', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(Effect.logWarning('cart_expired').pipe(Effect.annotateLogs('route', '/checkout')), {
        enableLogs: true,
        environment: 'test',
      });

      assert.isTrue(sentText(sent, '"type":"log"'));
      assert.isTrue(sentText(sent, '"body":"cart_expired"'));
      assert.isTrue(sentText(sent, '"level":"warn"'));
      assert.isTrue(sentText(sent, '"route"'));
    });
  });

  it.effect('sends no logs without enableLogs, but records them as breadcrumbs', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(Effect.logInfo('cart_opened').pipe(Effect.andThen(captureMessage('checkout started'))));

      assert.isFalse(sentText(sent, '"type":"log"'));
      assert.isTrue(sentText(sent, '"message":"cart_opened"'));
      assert.isTrue(sentText(sent, '"category":"log"'));
    });
  });

  it.effect('drops the logs beforeSendLog drops', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(Effect.logWarning('cart_expired'), {
        beforeSendLog: Option.none,
        enableLogs: true,
      });

      assert.strictEqual(sent.length, 0);
    });
  });

  it.effect('drops a log and its breadcrumb and logs which callbacks threw when they throw', () => {
    return Effect.gen(function* () {
      const { logged, value } = yield* withInternalLogs(
        'sentry_callback_threw',
        'callback',
        runWithSentry(Effect.logWarning('cart_expired').pipe(Effect.andThen(captureMessage('checkout started'))), {
          beforeBreadcrumb: () => {
            throw new RangeError('beforeBreadcrumb failed');
          },
          beforeSendLog: () => {
            throw new RangeError('beforeSendLog failed');
          },
          enableLogs: true,
        }),
      );

      assert.isFalse(sentText(value.sent, 'cart_expired'));
      assert.isTrue(sentText(value.sent, '"formatted":"checkout started"'));
      assert.sameMembers([...logged], ['before_breadcrumb', 'before_send_log']);
    });
  });

  it.effect('carries the span a log is written in', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(Effect.logInfo('stock_reserved').pipe(Effect.withSpan('checkout')), {
        enableLogs: true,
      });

      assert.isTrue(sentText(sent, '"span_id"'));
    });
  });

  it.effect('sends a full batch of logs before the layer closes', () => {
    return Effect.gen(function* () {
      const lines = Effect.forEach(
        Array.range(1, 101),
        () => {
          return Effect.logInfo('stock_reserved');
        },
        {
          concurrency: 1,
        },
      );

      const { sent } = yield* runWithSentry(lines, {
        enableLogs: true,
      });

      assert.strictEqual(countOf(sent, '"type":"log"'), 2);
    });
  });
});
