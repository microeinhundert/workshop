import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Duration, Effect, Option } from 'effect';

import { addBreadcrumb, captureCause, captureException, captureMessage, flush, SentryUserIdSchema, withContext, withExtra, withFingerprint, withIsolationScope, withLevel, withTags, withUser } from '#src/app/sentry.ts';
import { withInternalLogs } from '#tests/helpers/recorded-logs.ts';
import { countOf, holdsText, runWithSentry, TEST_ENVELOPE_URL } from '#tests/helpers/recording-sentry.ts';
import { PaymentDeclined, QuotaReached, RetryPlanned } from '#tests/helpers/stand-in-failures.ts';

describe('sentry', () => {
  describe('captureException', () => {
    it.effect('sends an error event to the envelope URL of the DSN, signed with its key', () => {
      return Effect.gen(function* () {
        const { sent, value } = yield* runWithSentry(captureException(new TypeError('x is undefined')));

        assert.isTrue(Option.isSome(value));
        assert.strictEqual(sent.length, 1);
        assert.strictEqual(sent[0]?.url, TEST_ENVELOPE_URL);
        assert.include(sent[0]?.auth, 'sentry_key=abc123');
        assert.isTrue(holdsText(sent, '"type":"event"'));
        assert.isTrue(holdsText(sent, '"type":"TypeError"'));
        assert.isTrue(holdsText(sent, '"handled":true'));
      });
    });

    it.effect('sends nothing when beforeSend drops the event', () => {
      return Effect.gen(function* () {
        const { sent, value } = yield* runWithSentry(captureException(new TypeError('x is undefined')), {
          beforeSend: Option.none,
        });

        assert.isTrue(Option.isNone(value));
        assert.strictEqual(sent.length, 0);
      });
    });

    it.effect('drops the event and logs which callback threw when beforeSend throws', () => {
      return Effect.gen(function* () {
        const { logged, value } = yield* withInternalLogs(
          'sentry_callback_threw',
          'callback',
          runWithSentry(captureException(new TypeError('x is undefined')), {
            beforeSend: () => {
              throw new RangeError('beforeSend failed');
            },
          }),
        );

        assert.isTrue(Option.isNone(value.value));
        assert.strictEqual(value.sent.length, 0);
        assert.deepStrictEqual(logged, ['before_send']);
      });
    });

    it.effect('sends nothing when the sample rate is zero', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(captureException(new TypeError('x is undefined')), {
          sampleRate: 0,
        });

        assert.strictEqual(sent.length, 0);
      });
    });
  });

  describe('captureCause', () => {
    it.effect('sends a failure at the level its severity asks for', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(QuotaReached.make({}).pipe(Cause.fail, captureCause));

        assert.isTrue(holdsText(sent, '"type":"QuotaReached"'));
        assert.isTrue(holdsText(sent, '"level":"warning"'));
      });
    });

    it.effect('sends a failure that asks for no severity at the level of an error beside a crash that asks for less', () => {
      return Effect.gen(function* () {
        const cause = Cause.fail(PaymentDeclined.make({})).pipe(Cause.combine(Cause.die(RetryPlanned.make({}))));
        const { sent } = yield* runWithSentry(captureCause(cause));

        assert.isTrue(holdsText(sent, '"type":"PaymentDeclined"'));
        assert.isTrue(holdsText(sent, '"level":"error"'));
      });
    });

    it.effect('sends a failure that asks to be no more than information at that level', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(RetryPlanned.make({}).pipe(Effect.withErrorReporting, Effect.ignore));

        assert.isTrue(holdsText(sent, '"level":"info"'));
      });
    });

    it.effect('sends a crash that asks for no severity at the level of an error', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(captureCause(Cause.die(new TypeError('x is undefined'))));

        assert.isTrue(holdsText(sent, '"level":"error"'));
      });
    });

    it.effect('sends nothing for a cause of interruptions only', () => {
      return Effect.gen(function* () {
        const { sent, value } = yield* runWithSentry(Cause.interrupt().pipe(captureCause));

        assert.isTrue(Option.isNone(value));
        assert.strictEqual(sent.length, 0);
      });
    });
  });

  describe('captureMessage', () => {
    it.effect('sends the scope of the fiber with the message', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(
          captureMessage('checkout started').pipe(
            withTags({
              region: 'eu',
            }),
            withUser({
              id: SentryUserIdSchema.make('user-1'),
            }),
            withLevel('warning'),
            withExtra({
              attempt: 2,
            }),
            withContext('cart', {
              items: 3,
            }),
            withFingerprint(['checkout']),
            Effect.annotateLogs('route', '/checkout'),
          ),
          {
            environment: 'test',
            release: 'site@1.0.0',
          },
        );

        assert.isTrue(holdsText(sent, '"formatted":"checkout started"'));
        assert.isTrue(holdsText(sent, '"region":"eu"'));
        assert.isTrue(holdsText(sent, '"route":"/checkout"'));
        assert.isTrue(holdsText(sent, '"id":"user-1"'));
        assert.isTrue(holdsText(sent, '"level":"warning"'));
        assert.isTrue(holdsText(sent, '"attempt":2'));
        assert.isTrue(holdsText(sent, '"cart":{"items":3}'));
        assert.isTrue(holdsText(sent, '"fingerprint":["checkout"]'));
        assert.isTrue(holdsText(sent, '"environment":"test"'));
        assert.isTrue(holdsText(sent, '"release":"site@1.0.0"'));
      });
    });

    it.effect('does nothing without the layer', () => {
      return Effect.gen(function* () {
        const id = yield* captureMessage('checkout started');

        assert.isTrue(Option.isNone(id));
      });
    });
  });

  describe('addBreadcrumb', () => {
    it.effect('sends the breadcrumbs recorded before an event with it', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(
          addBreadcrumb({
            message: 'cart opened',
          }).pipe(Effect.andThen(captureMessage('checkout started'))),
        );

        assert.isTrue(holdsText(sent, '"message":"cart opened"'));
      });
    });

    it.effect('keeps the breadcrumbs of an isolation scope to the events captured in it', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(
          addBreadcrumb({
            message: 'cart opened',
          }).pipe(withIsolationScope, Effect.andThen(captureMessage('checkout started'))),
        );

        assert.isFalse(holdsText(sent, '"message":"cart opened"'));
      });
    });

    it.effect('keeps only the latest breadcrumbs that beforeBreadcrumb keeps', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(
          Effect.andThen(
            Effect.forEach(
              ['first', 'second', 'third', 'secret'],
              (message) => {
                return addBreadcrumb({
                  message,
                });
              },
              {
                concurrency: 1,
              },
            ),
            captureMessage('checkout started'),
          ),
          {
            beforeBreadcrumb: (breadcrumb) => {
              return Option.liftPredicate(breadcrumb, (kept) => {
                return kept.message !== 'secret';
              });
            },
            maxBreadcrumbs: 2,
          },
        );

        assert.isFalse(holdsText(sent, '"message":"first"'));
        assert.isTrue(holdsText(sent, '"message":"second"'));
        assert.isTrue(holdsText(sent, '"message":"third"'));
        assert.isFalse(holdsText(sent, '"message":"secret"'));
      });
    });

    it.effect('does nothing without the layer', () => {
      return addBreadcrumb({
        message: 'cart opened',
      });
    });
  });

  describe('the error reporter', () => {
    it.effect('sends the errors Effect reports as unhandled error events', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(PaymentDeclined.make({}).pipe(Effect.withErrorReporting, Effect.ignore));

        assert.isTrue(holdsText(sent, '"type":"PaymentDeclined"'));
        assert.isTrue(holdsText(sent, '"handled":false'));
        assert.isTrue(holdsText(sent, '"level":"error"'));
      });
    });

    it.effect('sends a reported error at the level its severity asks for', () => {
      return Effect.gen(function* () {
        const { sent } = yield* runWithSentry(QuotaReached.make({}).pipe(Effect.withErrorReporting, Effect.ignore));

        assert.isTrue(holdsText(sent, '"level":"warning"'));
      });
    });

    it.effect('sends a crash at the level of an error beside a failure that asks for less', () => {
      return Effect.gen(function* () {
        const cause = Cause.fail(RetryPlanned.make({})).pipe(Cause.combine(Cause.die(new TypeError('x is undefined'))));
        const { sent } = yield* runWithSentry(cause.pipe(Effect.failCause, Effect.withErrorReporting, Effect.exit));

        const crash = Array.filter(sent, (envelope) => {
          return holdsText([envelope], '"type":"TypeError"');
        });

        assert.lengthOf(crash, 1);
        assert.isTrue(holdsText(crash, '"level":"error"'));
      });
    });

    it.effect('sends one event per reported error, each of its own type', () => {
      return Effect.gen(function* () {
        const cause = Cause.fail(PaymentDeclined.make({})).pipe(Cause.combine(Cause.die(new TypeError('x is undefined'))));
        const { sent } = yield* runWithSentry(cause.pipe(Effect.failCause, Effect.withErrorReporting, Effect.exit));

        assert.strictEqual(countOf(sent, '"type":"PaymentDeclined"'), 1);
        assert.strictEqual(countOf(sent, '"type":"TypeError"'), 1);
      });
    });
  });

  describe('flush', () => {
    it.effect('answers that every envelope was sent', () => {
      return Effect.gen(function* () {
        const { sent, value } = yield* runWithSentry(captureMessage('checkout started').pipe(Effect.andThen(flush(Duration.seconds(1)))));

        assert.isTrue(value);
        assert.strictEqual(sent.length, 1);
      });
    });

    it.effect('answers true without the layer', () => {
      return Effect.gen(function* () {
        const flushed = yield* flush(Duration.seconds(1));

        assert.isTrue(flushed);
      });
    });
  });
});
