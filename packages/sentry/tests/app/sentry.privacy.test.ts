import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, String } from 'effect';

import { addBreadcrumb, captureEvent, captureException, captureMessage, type SentryOptions, withContext, withExtra, withTags } from '#src/app/sentry.ts';
import { withInternalLogs } from '#tests/helpers/recorded-logs.ts';
import { countOf, holdsText, runWithSentry } from '#tests/helpers/recording-sentry.ts';

/**
 * Options that send everything with one word replaced wherever it stands.
 */
const SCRUBBED: Omit<SentryOptions, 'dsn'> = {
  enableLogs: true,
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

/**
 * What a program says of itself, in words that are the names of an account too.
 */
const SELF: Omit<SentryOptions, 'dsn'> = {
  enableLogs: true,
  environment: 'app-stage',
  release: 'shop-app@1',
  scrub: String.replaceAll(/app|sentry|shop/gu, '[gone]'),
  tags: {
    app: 'shop',
  },
  tracesSampleRate: 1,
};

/**
 * An error in a trace, and a log.
 */
const reportOnce = Effect.gen(function* () {
  yield* captureMessage('shop closed').pipe(Effect.withSpan('checkout'));
  yield* Effect.logInfo('cart_opened');
});

describe('what leaves the program', () => {
  it.effect('holds no text that scrub replaces, in events, breadcrumbs, logs, transactions and headers', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(reportSecrets, SCRUBBED);

      assert.isTrue(holdsText(sent, '[gone] breadcrumb'));
      assert.isTrue(holdsText(sent, '"body":"[gone]_opened"'));
      assert.isTrue(holdsText(sent, '"[gone] annotation"'));
      assert.isTrue(holdsText(sent, '"value":"[gone] cause"'));
      assert.isTrue(holdsText(sent, '"filename":"/[gone]/file.js"'));
      assert.isTrue(holdsText(sent, '"transaction":"[gone] root"'));
      assert.isTrue(holdsText(sent, '"description":"[gone] child"'));
      assert.isFalse(holdsText(sent, 'secret'));
    });
  });

  it.effect('keeps the names of the fields Sentry reads, though scrub would replace them', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(captureMessage('checkout started'), {
        scrub: String.replaceAll('platform', '[gone]'),
      });

      assert.isTrue(holdsText(sent, '"platform":"javascript"'));
    });
  });

  it.effect('keeps the words Sentry reads an event by, though scrub would replace them', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(captureMessage('an info for all'), {
        scrub: String.replaceAll('info', '[gone]'),
      });

      assert.isTrue(holdsText(sent, '"level":"info"'));
      assert.isTrue(holdsText(sent, 'an [gone] for all'));
    });
  });

  it.effect('keeps what the program says of itself, though scrub would replace it', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(reportOnce, SELF);

      assert.strictEqual(countOf(sent, '"tags":{"app":"shop"}'), 2);
      assert.isTrue(holdsText(sent, '"app":{"type":"string","value":"shop"}'));
      assert.isTrue(holdsText(sent, '"sentry.environment":{"type":"string","value":"app-stage"}'));
      assert.isTrue(holdsText(sent, '"sentry.release":{"type":"string","value":"shop-app@1"}'));
      // The event, the transaction, and the trace in the header of each.
      assert.strictEqual(countOf(sent, '"environment":"app-stage"'), 4);
      assert.strictEqual(countOf(sent, '"release":"shop-app@1"'), 4);
      assert.isTrue(holdsText(sent, '"formatted":"[gone] closed"'));
    });
  });

  it.effect('keeps a tag of the program that is called like another word it says of itself', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(reportOnce, {
        ...SELF,
        tags: {
          environment: 'shop',
        },
      });

      assert.strictEqual(countOf(sent, '"tags":{"environment":"shop"}'), 2);
      assert.isTrue(holdsText(sent, '"environment":{"type":"string","value":"shop"}'));
      assert.strictEqual(countOf(sent, '"environment":"app-stage"'), 4);
    });
  });

  it.effect('scrubs what else stands where the program speaks of itself', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSentry(reportOnce, {
        ...SELF,
        beforeSend: (event) => {
          return Option.some({
            ...event,
            release: 'app of somebody',
            tags: {
              app: 'app of somebody',
            },
          });
        },
      });

      assert.isFalse(holdsText(sent, 'app of somebody'));
      assert.isTrue(holdsText(sent, '"release":"[gone] of somebody"'));
      assert.isTrue(holdsText(sent, '"[gone]":"[gone] of somebody"'));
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
      assert.isTrue(holdsText(sent, '"infer_ip":"never","infer_user_agent":"never"'));
      assert.isTrue(holdsText(sent, '"version":2'));
    });
  });
});
