import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Layer, Option, type Redacted } from 'effect';

import { consentedReportsLayer } from '#src/features/reports/lib/consented-reports.ts';
import { sentryReportServiceLayer } from '#src/features/reports/lib/sentry-report-service.ts';
import { Reports } from '#src/features/reports/model/reports.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import { recordedSentry, SENTRY_ADDRESS } from '#tests/helpers/recorded-sentry.ts';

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
  }).pipe(provideBuilt(Layer.provide(reportsLayer, [clientLayer, Layer.succeed(LauncherFolder, folder)])));
});

layer(NodeServices.layer)('what a Stage is started with', (it) => {
  it.effect('names its address, release and trace after a yes', () => {
    return Effect.gen(function* () {
      const { span, variables } = yield* startedWith(SENTRY_ADDRESS, [true]);

      const { SENTRY_BAGGAGE, ...rest } = variables;

      assert.deepStrictEqual(rest, {
        SENTRY_DSN: 'https://perihelion@sentry.test/1',
        SENTRY_ENVIRONMENT: 'development',
        SENTRY_RELEASE: 'perihelion-stage@1.4.0',
        SENTRY_TRACE: span,
        SENTRY_TRACES_SAMPLE_RATE: '1',
      });
      assert.include(SENTRY_BAGGAGE, 'sentry-release=perihelion-launcher%400.1.0');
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
  ])('is nothing $title', ({ address, choices }) => {
    return Effect.gen(function* () {
      const { variables } = yield* startedWith(address, choices);

      assert.deepStrictEqual(variables, {});
    });
  });
});
