import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Duration, Effect, Layer, Option, Redacted } from 'effect';
import { HttpClient } from 'effect/http';

import { addBreadcrumb, captureException, captureMessage, flush, layerSwitch, type SentryOptions, SentrySwitch, traceHeaders, withIsolationScope } from '#src/app/sentry.ts';
import { countOf, holdsText, makeRecordingSentry, TEST_DSN } from '#tests/helpers/recording-sentry.ts';

/**
 * The options every test switches on: every trace and every log is sent.
 */
const EVERYTHING: Omit<SentryOptions, 'dsn'> = {
  enableLogs: true,
  tracesSampleRate: 1,
};

/**
 * Turns Sentry on.
 */
const turnOn = Effect.flatMap(Effect.service(SentrySwitch), (sentrySwitch) => {
  return sentrySwitch.turnOn;
});

/**
 * Turns Sentry off.
 */
const turnOff = Effect.flatMap(Effect.service(SentrySwitch), (sentrySwitch) => {
  return sentrySwitch.turnOff;
});

/**
 * An error, a log, a breadcrumb and a span, each named after when it happened.
 */
const report = Effect.fnUntraced(function* (moment: string) {
  yield* addBreadcrumb({
    message: `breadcrumb ${moment}`,
  });
  yield* Effect.logInfo('cart_opened').pipe(Effect.annotateLogs('moment', `log ${moment}`));
  yield* Effect.void.pipe(Effect.withSpan(`span ${moment}`));

  return yield* captureException(new TypeError(`error ${moment}`));
});

/**
 * Runs an effect under a switch that starts off, over a stand-in Sentry that answers after the given delay, closes the
 * switch and answers the effect's value with the envelopes the stand-in got.
 */
const runWithSwitch = Effect.fnUntraced(function* <Value, Failure>(effect: Effect.Effect<Value, Failure, SentrySwitch>, delay: Option.Option<Duration.Input> = Option.none()) {
  const sentry = yield* makeRecordingSentry(
    {
      status: 200,
    },
    delay,
  );

  const layer = layerSwitch({
    ...EVERYTHING,
    dsn: Redacted.make(TEST_DSN),
  }).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, sentry.client)));

  const value = yield* effect.pipe(provideBuilt(layer));

  return {
    answered: yield* sentry.answered,
    sent: yield* sentry.sent,
    value,
  };
});

describe('the switch', () => {
  it.effect('sends nothing while it was never turned on', () => {
    return Effect.gen(function* () {
      const { sent, value } = yield* runWithSwitch(report('before'));

      assertNone(value);
      assert.strictEqual(sent.length, 0);
    });
  });

  it.effect('sends errors, logs, breadcrumbs and transactions once it is turned on', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSwitch(Effect.andThen(turnOn, report('after')));

      assert.isTrue(holdsText(sent, '"value":"error after"'));
      assert.isTrue(holdsText(sent, '"message":"breadcrumb after"'));
      assert.isTrue(holdsText(sent, '"value":"log after"'));
      assert.isTrue(holdsText(sent, '"transaction":"span after"'));
    });
  });

  it.effect('sends nothing of what happened before it was turned on with what happens after', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSwitch(
        Effect.gen(function* () {
          yield* report('before');
          yield* turnOn;
          yield* report('after');
        }),
      );

      assert.isTrue(holdsText(sent, 'after'));
      assert.isFalse(holdsText(sent, 'before'));
    });
  });

  it.effect('sends no transaction of a span that began before it was turned on, nor of the spans below it', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSwitch(turnOn.pipe(Effect.andThen(Effect.void.pipe(Effect.withSpan('child'))), Effect.withSpan('begun before')));

      assert.strictEqual(sent.length, 0);
    });
  });

  it.effect('sends nothing after it is turned off', () => {
    return Effect.gen(function* () {
      const { sent, value } = yield* runWithSwitch(
        Effect.gen(function* () {
          yield* turnOn;
          yield* turnOff;

          return yield* report('after');
        }),
      );

      assertNone(value);
      assert.strictEqual(sent.length, 0);
    });
  });

  it.effect('throws away the logs collected before it is turned off', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSwitch(turnOn.pipe(Effect.andThen(Effect.logInfo('collected')), Effect.andThen(turnOff)));

      assert.strictEqual(sent.length, 0);
    });
  });

  it.effect('stops an envelope on its way when it is turned off', () => {
    return Effect.gen(function* () {
      const { answered, sent } = yield* runWithSwitch(
        Effect.gen(function* () {
          yield* turnOn;
          yield* captureMessage('checkout started');
          yield* Effect.yieldNow;
          yield* turnOff;
        }),
        Option.some(Duration.seconds(1)),
      );

      assert.strictEqual(sent.length, 1);
      assert.strictEqual(answered, 0);
    });
  });

  it.effect('sends no transaction of a span that ran while it was turned off, though it is on again', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSwitch(
        Effect.gen(function* () {
          yield* turnOn;
          yield* Effect.withSpan(Effect.andThen(turnOff, turnOn).pipe(Effect.andThen(Effect.void.pipe(Effect.withSpan('child')))), 'interrupted');
        }),
      );

      assert.strictEqual(sent.length, 0);
    });
  });

  it.effect('carries no breadcrumb over a time it was off, in an isolation scope either', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSwitch(
        withIsolationScope(
          Effect.gen(function* () {
            yield* turnOn;
            yield* addBreadcrumb({
              message: 'first',
            });
            yield* turnOff;
            yield* turnOn;
            yield* addBreadcrumb({
              message: 'second',
            });
            yield* captureMessage('checkout started');
          }),
        ),
      );

      assert.isFalse(holdsText(sent, '"message":"first"'));
      assert.isTrue(holdsText(sent, '"message":"second"'));
    });
  });

  it.effect('keeps what it collected when it is turned on again while it is on', () => {
    return Effect.gen(function* () {
      const { sent } = yield* runWithSwitch(turnOn.pipe(Effect.andThen(Effect.logInfo('collected')), Effect.andThen(turnOn)));

      assert.strictEqual(countOf(sent, '"body":"collected"'), 1);
    });
  });

  it.effect('names no trace to carry on while it is off', () => {
    return Effect.gen(function* () {
      const { value } = yield* runWithSwitch(
        Effect.gen(function* () {
          const off = yield* traceHeaders;

          yield* turnOn;

          const on = yield* Effect.withSpan(traceHeaders, 'checkout');

          return {
            off,
            on,
          };
        }),
      );

      assertNone(value.off);
      assert.isTrue(Option.isSome(value.on));
    });
  });

  it.effect('has nothing to flush while it is off', () => {
    return Effect.gen(function* () {
      const { value } = yield* runWithSwitch(flush(Duration.seconds(1)));

      assert.isTrue(value);
    });
  });

  it.effect('fails to build with a DSN that is none, before it is ever turned on', () => {
    return Effect.gen(function* () {
      const sentry = yield* makeRecordingSentry();

      const failure = yield* Effect.void.pipe(
        provideBuilt(
          layerSwitch({
            dsn: Redacted.make('not a dsn'),
          }).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, sentry.client))),
        ),
        Effect.flip,
        Effect.option,
      );

      assertSome(
        Option.map(failure, ({ _tag }) => {
          return _tag;
        }),
        'InvalidSentryDsn',
      );
    });
  });
});
