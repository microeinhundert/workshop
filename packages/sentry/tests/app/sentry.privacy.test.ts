import { assert, describe, it } from '@effect/vitest';
import { Effect, String } from 'effect';

import { addBreadcrumb, captureEvent, captureException, captureMessage, type SentryOptions, withContext, withExtra, withTags } from '#src/app/sentry.ts';
import { withInternalLogs } from '#tests/helpers/recorded-logs.ts';
import { countOf, runWithSentry, sentText } from '#tests/helpers/recording-sentry.ts';

/**
 * Options that send everything with one word replaced wherever it stands.
 */
const SCRUBBED: Omit<SentryOptions, 'dsn'> = {
  enableLogs: true,
  environment: 'secret-stage',
  release: 'secret@1',
  scrub: String.replaceAll('secret', '[gone]'),
  serverName: 'secret-host',
  tracesSampleRate: 1,
};

/**
 * An error, a log, a breadcrumb and a transaction with the word in every text a program can put into them.
 */
const reportSecrets = Effect.gen(function* () {
  yield* addBreadcrumb({
    data: {
      'secret key': ['a secret', 'another secret'],
    },
    message: 'secret breadcrumb',
  });
  yield* Effect.logInfo('secret_opened').pipe(Effect.annotateLogs('secret annotation', 'secret value'));
  yield* captureException(
    new TypeError('secret message', {
      cause: new RangeError('secret cause'),
    }),
  ).pipe(
    withTags({
      place: 'secret tag',
    }),
    withExtra({
      'secret extra': 'secret',
    }),
    withContext('place', {
      name: 'secret context',
    }),
  );
  yield* captureEvent({
    exception: {
      values: [
        {
          stacktrace: {
            frames: [
              {
                filename: '/secret/file.js',
                function: 'secretFunction',
              },
            ],
          },
          type: 'secretError',
        },
      ],
    },
  });
  yield* Effect.void.pipe(
    Effect.withSpan('secret child', {
      attributes: {
        path: '/secret/child',
      },
    }),
    Effect.withSpan('secret root', {
      attributes: {
        path: '/secret/root',
      },
    }),
  );
});

describe('what leaves the program', () => {
  it.effect('holds no text that scrub replaces, in events, breadcrumbs, logs, transactions and headers', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(reportSecrets, SCRUBBED);

      assert.isTrue(sentText(sent, '[gone] breadcrumb'));
      assert.isTrue(sentText(sent, '"body":"[gone]_opened"'));
      assert.isTrue(sentText(sent, '"[gone] annotation"'));
      assert.isTrue(sentText(sent, '"value":"[gone] cause"'));
      assert.isTrue(sentText(sent, '"filename":"/[gone]/file.js"'));
      assert.isTrue(sentText(sent, '"transaction":"[gone] root"'));
      assert.isTrue(sentText(sent, '"description":"[gone] child"'));
      assert.isFalse(sentText(sent, 'secret'));
    });
  });

  it.effect('keeps the names of the fields Sentry reads, though scrub would replace them', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(captureMessage('checkout started'), {
        scrub: String.replaceAll('platform', '[gone]'),
      });

      assert.isTrue(sentText(sent, '"platform":"javascript"'));
    });
  });

  it.effect('keeps the words Sentry reads an event by, though scrub would replace them', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(captureMessage('an info for all'), {
        scrub: String.replaceAll('info', '[gone]'),
      });

      assert.isTrue(sentText(sent, '"level":"info"'));
      assert.isTrue(sentText(sent, 'an [gone] for all'));
    });
  });

  it.effect('drops an envelope whose text scrub throws on', () => {
    return Effect.gen(function* () {
      const { logged, value } = yield* withInternalLogs(
        'sentry_envelope_dropped',
        'reason',
        runWithSentry(captureMessage('checkout started'), {
          scrub: () => {
            throw new RangeError('scrub failed');
          },
        }),
      );

      assert.strictEqual(value.sent.length, 0);
      assert.deepStrictEqual(logged, ['send_defect']);
    });
  });

  it.effect('tells Sentry to derive no address of the sender for an event, a transaction and a log', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(
        Effect.gen(function* () {
          yield* captureMessage('checkout started');
          yield* Effect.logInfo('cart_opened');
          yield* Effect.void.pipe(Effect.withSpan('checkout'));
        }),
        {
          enableLogs: true,
          tracesSampleRate: 1,
        },
      );

      assert.strictEqual(countOf(sent, '"settings":{"infer_ip":"never"}'), 2);
      assert.isTrue(sentText(sent, '"infer_ip":"never","infer_user_agent":"never"'));
      assert.isTrue(sentText(sent, '"version":2'));
    });
  });
});
