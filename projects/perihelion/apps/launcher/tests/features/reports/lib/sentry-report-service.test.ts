import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Cause, Effect, ErrorReporter, Layer, Option, type Redacted, Schema } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { thisMachine } from '#src/features/reports/api/this-machine.ts';
import { consentedReportsLayer } from '#src/features/reports/lib/consented-reports.ts';
import { sentryReportServiceLayer } from '#src/features/reports/lib/sentry-report-service.ts';
import { ConsentIdSchema } from '#src/features/reports/model/reports-standing.ts';
import { Reports } from '#src/features/reports/model/reports.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { countIn, recordedSentry, SENTRY_ADDRESS } from '#tests/helpers/recorded-sentry.ts';

/**
 * What a Stage of version 1.4.0 is started with after the choices, inside a span whose ids it also gives.
 */
const startedWith = Effect.fnUntraced(function* (address: Option.Option<Redacted.Redacted>, choices: readonly boolean[]) {
  const folder = yield* temporaryDirectory();
  const { clientLayer } = yield* recordedSentry;

  const reportsLayer = consentedReportsLayer(
    sentryReportServiceLayer({
      address,
      environment: 'development',
      names: thisMachine,
      version: '0.1.0',
    }),
  );

  return yield* Effect.gen(function* () {
    const { choose, stageVariables } = yield* Reports;

    yield* Effect.forEach(choices, choose, {
      concurrency: 1,
      discard: true,
    });

    const [span, variables] = yield* Effect.withSpan(
      Effect.all([Effect.currentSpan, stageVariables('1.4.0')], {
        concurrency: 1,
      }),
      'start',
    );

    return {
      span: `${span.traceId}-${span.spanId}-1`,
      variables,
    };
  }).pipe(provideBuilt(Layer.provide(reportsLayer, [clientLayer, Layer.succeed(LauncherFolder, folder), SecureRandom.layerWebCrypto])));
});

/**
 * What is sent of an error, a log and a trace where the account
 * and the machine have the names the Launcher calls itself by.
 */
const sentByNamesake = Effect.gen(function* () {
  const folder = yield* temporaryDirectory();
  const { clientLayer, sent } = yield* recordedSentry;

  const reportsLayer = consentedReportsLayer(
    sentryReportServiceLayer({
      address: SENTRY_ADDRESS,
      environment: 'production',
      names: Effect.succeed({
        computer: 'production',
        home: '/Users/launcher',
        machine: 'production.local',
        person: 'Perihelion Launcher',
        user: 'launcher',
      }),
      version: '0.1.0',
    }),
  );

  yield* Effect.gen(function* () {
    yield* Reports.use(({ choose }) => {
      return choose(true);
    });
    yield* ErrorReporter.report(Cause.die(new Error('no lamp in /Users/launcher/hall of launcher')));
    yield* Effect.logWarning('lamp_burst').pipe(Effect.annotateLogs('owner', 'launcher'));
    yield* Effect.void.pipe(Effect.withSpan('install'));
  }).pipe(provideBuilt(Layer.provide(reportsLayer, [clientLayer, Layer.succeed(LauncherFolder, folder), SecureRandom.layerWebCrypto])));

  return yield* sent;
});

layer(NodeServices.layer)('the reports to Sentry', (it) => {
  it.effect('say what the Launcher is where a person and a machine have the same name, which stands nowhere else', () => {
    return Effect.gen(function* () {
      const sent = yield* sentByNamesake;

      assert.strictEqual(countIn(sent, '"app":"launcher"'), 2);
      assert.include(sent, '"app":{"type":"string","value":"launcher"}');
      assert.include(sent, '"release":"perihelion-launcher@0.1.0"');
      assert.include(sent, '"environment":"production"');
      assert.include(sent, '"sentry.release":{"type":"string","value":"perihelion-launcher@0.1.0"}');
      assert.include(sent, '"sentry.environment":{"type":"string","value":"production"}');
      assert.include(sent, 'no lamp in ~/hall of [user]');
      assert.include(sent, '"owner":{"type":"string","value":"[user]"}');
      assert.notInclude(sent, '[machine]');
    });
  });

  it.effect('start a Stage with their address, release and trace, and the id of the yes, after one', () => {
    return Effect.gen(function* () {
      const { span, variables } = yield* startedWith(SENTRY_ADDRESS, [true]);

      const { SENTRY_BAGGAGE, SENTRY_CONSENT, ...rest } = variables;

      assert.deepStrictEqual(rest, {
        SENTRY_DSN: 'https://perihelion@sentry.test/1',
        SENTRY_ENVIRONMENT: 'development',
        SENTRY_RELEASE: 'perihelion-stage@1.4.0',
        SENTRY_TRACE: span,
        SENTRY_TRACES_SAMPLE_RATE: '1',
      });
      assert.include(SENTRY_BAGGAGE, 'sentry-release=perihelion-launcher%400.1.0');
      assert.isTrue(Schema.is(ConsentIdSchema)(SENTRY_CONSENT));
    });
  });

  it.effect.each([
    {
      address: SENTRY_ADDRESS,
      choices: [],
      title: 'without a choice',
    },
    {
      address: SENTRY_ADDRESS,
      choices: [true, false],
      title: 'after a no',
    },
    {
      address: Option.none(),
      choices: [true],
      title: 'in a build without an address',
    },
  ])('start a Stage with nothing $title', ({ address, choices }) => {
    return Effect.gen(function* () {
      const { variables } = yield* startedWith(address, choices);

      assert.deepStrictEqual(variables, {});
    });
  });
});
