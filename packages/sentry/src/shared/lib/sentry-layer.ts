import { Config, Effect, Layer, Option, Tracer } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import { layerClient, SentryClient } from '#src/shared/lib/sentry-client.ts';
import { layerErrorReporter } from '#src/shared/lib/sentry-error-reporter.ts';
import { layerLogger } from '#src/shared/lib/sentry-logger.ts';
import type { SentryOptions } from '#src/shared/lib/sentry-options.ts';
import { makeSentryTracer } from '#src/shared/lib/sentry-tracer.ts';

/**
 * The client's tracer, logger and error reporter: spans become transactions, logs breadcrumbs and Sentry logs, and
 * the errors Effect reports error events.
 */
const layerInstrumentation = SentryClient.pipe(
  Effect.map((client) => {
    return Layer.mergeAll(
      Layer.succeed(
        Tracer.Tracer,
        makeSentryTracer({
          onTransactionEnd: client.sendTransaction,
          random: client.random,
          tracesSampler: client.options.tracesSampler,
        }),
      ),
      layerLogger,
      layerErrorReporter,
    );
  }),
  Layer.unwrap,
);

/**
 * Sends the program's errors, spans and logs to Sentry: provides the client the capture API reads, and installs its
 * tracer in place of the one in place and its logger and error reporter beside the ones in place. Closing the layer
 * sends what is collected and waits up to `shutdownTimeout` for the envelopes in flight.
 */
export const layer = (options: SentryOptions) => {
  return Layer.provideMerge(layerInstrumentation, layerClient(options));
};

/**
 * The settings `layerConfig` reads, as the official SDK names them.
 */
const SentryConfig = Config.all({
  dsn: Config.option(Config.Redacted('SENTRY_DSN')),
  environment: Config.option(Config.String('SENTRY_ENVIRONMENT')),
  release: Config.option(Config.String('SENTRY_RELEASE')),
  sampleRate: Config.option(Config.Finite('SENTRY_SAMPLE_RATE')),
  tracesSampleRate: Config.option(Config.Finite('SENTRY_TRACES_SAMPLE_RATE')),
});

/**
 * The layer of the options given, with the DSN, environment, release and sample rates read from `SENTRY_DSN`,
 * `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `SENTRY_SAMPLE_RATE` and `SENTRY_TRACES_SAMPLE_RATE` where they are set;
 * without `SENTRY_DSN` it installs nothing, so every capture does nothing.
 */
export const layerConfig = (options: Omit<SentryOptions, 'dsn'> = {}) => {
  return Layer.unwrap(
    Effect.map(SentryConfig, (config) => {
      if (Option.isNone(config.dsn)) {
        return Layer.empty;
      }

      return layer({
        ...options,
        ...optionalField('environment', config.environment),
        ...optionalField('release', config.release),
        ...optionalField('sampleRate', config.sampleRate),
        ...optionalField('tracesSampleRate', config.tracesSampleRate),
        dsn: config.dsn.value,
      });
    }),
  );
};
