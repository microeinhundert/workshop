import { Context, Duration, Effect, ErrorReporter, Layer, Option, Redacted } from 'effect';
import type { SecureRandom } from 'effect/crypto';
import type { HttpClient } from 'effect/http';
import { OtlpExporter, OtlpLogger, OtlpTracer } from 'effect/observability';

import { redactedOtlpSerialization } from '#src/shared/api/redacted-otlp-serialization.ts';
import { sentryDsn, type SentryProject } from '#src/shared/api/sentry-dsn.ts';
import { otlpHeaders, otlpUrl, SENTRY_CLIENT_NAME } from '#src/shared/api/sentry-endpoints.ts';
import { sentryErrorReporter } from '#src/shared/api/sentry-error-reporter.ts';
import { RequestTelemetry } from '#src/shared/lib/request-telemetry.ts';

/**
 * How long spans and logs wait in their queue before an export; the request's scope drains whatever is left when it
 * closes.
 */
const EXPORT_INTERVAL = Duration.seconds(5);

/**
 * The longest the request's scope waits, once it closes, for queued spans and logs to reach Sentry.
 */
const SHUTDOWN_TIMEOUT = Duration.seconds(2);

/**
 * The service every span and log names as its source.
 */
const RESOURCE = {
  serviceName: SENTRY_CLIENT_NAME,
};

/**
 * Reports a defect of the request as one Sentry event, beside the reporters the platform already has.
 */
const errorReporterLayer = (project: SentryProject) => {
  return sentryErrorReporter(project).pipe(
    Effect.map((reporter) => {
      return ErrorReporter.layer([reporter], {
        mergeWithExisting: true,
      });
    }),
    Layer.unwrap,
    Layer.provide(OtlpExporter.layerFlusher),
  );
};

/**
 * A tracer and a logger that send the request's spans and logs to the project's OTLP endpoints, and a reporter that
 * sends its defects as events, all with failure messages and stacks left out ({@link redactedOtlpSerialization}).
 */
const sentryLayer = (project: SentryProject) => {
  return Layer.mergeAll(
    OtlpTracer.layer({
      exportInterval: EXPORT_INTERVAL,
      headers: otlpHeaders(project),
      resource: RESOURCE,
      shutdownTimeout: SHUTDOWN_TIMEOUT,
      url: otlpUrl(project, 'traces'),
    }),
    OtlpLogger.layer({
      exportInterval: EXPORT_INTERVAL,
      headers: otlpHeaders(project),
      mergeWithExisting: true,
      resource: RESOURCE,
      shutdownTimeout: SHUTDOWN_TIMEOUT,
      url: otlpUrl(project, 'logs'),
    }),
    errorReporterLayer(project),
  ).pipe(Layer.provide(redactedOtlpSerialization));
};

/**
 * The Sentry project the request's environment names in `SENTRY_DSN`; a malformed DSN logs a warning that names the
 * setting, never its value, and leaves the request without telemetry.
 */
const sentryProject = sentryDsn.pipe(
  Effect.catch(() => {
    return Effect.logWarning('studio_telemetry_misconfigured').pipe(
      Effect.annotateLogs({
        setting: 'SENTRY_DSN',
      }),
      Effect.as(Option.none()),
    );
  }),
);

/**
 * The platform services a request's telemetry sends through.
 */
type TelemetryServices = Context.Context<HttpClient.HttpClient | SecureRandom.SecureRandom>;

/**
 * Builds one request's telemetry into its scope: the Sentry exporters of its project, or nothing without one.
 */
const requestTelemetry = Effect.fnUntraced(function* (services: TelemetryServices) {
  const project = yield* sentryProject;

  if (Option.isNone(project)) {
    return Context.empty();
  }

  return yield* project.value.pipe(Redacted.value, sentryLayer, Layer.provide(Layer.succeedContext(services)), Layer.build);
});

/**
 * Exports each request's telemetry to the Sentry project of its `SENTRY_DSN` ({@link RequestTelemetry}), through the
 * platform's HTTP client; without a DSN a request exports nothing.
 */
export const sentryTelemetryLayer = Layer.effect(RequestTelemetry, Effect.map(Effect.context<HttpClient.HttpClient | SecureRandom.SecureRandom>(), requestTelemetry));
