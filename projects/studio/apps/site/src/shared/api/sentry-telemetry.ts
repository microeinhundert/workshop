import { layerConfig, type SentryEvent, type SentryEventHint, type SentryException, type SentryStackFrame } from '@microeinhundert/sentry';
import { Array, Context, Effect, Layer, Option, pipe, Predicate, Struct } from 'effect';
import type { HttpClient } from 'effect/http';

import { exportedErrorName, isStudioFailure } from '#src/shared/lib/reported-errors.ts';
import { RequestTelemetry } from '#src/shared/lib/request-telemetry.ts';

/**
 * The client every event, transaction and log names as its sender, and the `sentry_client` of each request.
 */
const STUDIO_SDK = {
  name: 'studio-site',
  version: '1.0.0',
};

/**
 * Whether an event was captured from an expected failure rather than a defect: a failure Studio classifies, or any
 * error its class marks `Warn`.
 */
const isExpectedEvent = (hint: SentryEventHint) => {
  return (
    Option.exists(hint.error, isStudioFailure) ||
    Option.exists(hint.severity, (severity) => {
      return severity === 'Warn';
    })
  );
};

/**
 * A stack frame as it may leave the Worker: its function, line and column, never its file, whose path or URL may name
 * a host or a user's sandbox.
 */
const withoutFile = (frame: SentryStackFrame): SentryStackFrame => {
  return pipe(frame, Struct.omit(['filename']));
};

/**
 * The stack trace of an exception as it may leave the Worker: its frames without their files.
 */
const framesOnly = (stacktrace: NonNullable<SentryException['stacktrace']>) => {
  return {
    frames: Array.map(stacktrace.frames, withoutFile),
  };
};

/**
 * An exception as it may leave the Worker: its type as {@link exportedErrorName} names it, its mechanism and its frames
 * without their files, never its message, which may carry URLs, payloads or credentials.
 */
const typeOnly = (exception: SentryException): SentryException => {
  const reduced = {
    ...pipe(exception, Struct.pick(['mechanism'])),
    type: exportedErrorName(exception.type),
  };

  if (Predicate.isUndefined(exception.stacktrace)) {
    return reduced;
  }

  return {
    ...reduced,
    stacktrace: framesOnly(exception.stacktrace),
  };
};

/**
 * The event as it is sent: none for an expected failure, and every exception reduced to its type, mechanism and frames.
 */
const sentEvent = (event: SentryEvent, hint: SentryEventHint): Option.Option<SentryEvent> => {
  if (isExpectedEvent(hint)) {
    return Option.none();
  }

  if (Predicate.isUndefined(event.exception)) {
    return Option.some(event);
  }

  return Option.some({
    ...event,
    exception: {
      values: Array.map(event.exception.values, typeOnly),
    },
  });
};

/**
 * Sends a request's spans as one transaction, its logs as Sentry logs and its defects as error events to the project
 * of its configured DSN and environment, through `@microeinhundert/sentry`.
 */
const SENTRY_LAYER = layerConfig({
  beforeSend: sentEvent,
  enableLogs: true,
  sdk: STUDIO_SDK,
  tracesSampleRate: 1,
});

/**
 * The platform services a request's telemetry sends through.
 */
type TelemetryServices = Context.Context<HttpClient.HttpClient>;

/**
 * Builds one request's telemetry into its scope: the Sentry layer of its project, or nothing without one. A DSN that
 * names no project logs a warning that names the setting, never its value, and leaves the request without telemetry.
 */
const requestTelemetry = Effect.fnUntraced(
  function* (services: TelemetryServices) {
    return yield* SENTRY_LAYER.pipe(Layer.provide(Layer.succeedContext(services)), Layer.build);
  },
  Effect.catch(() => {
    return Effect.logWarning('studio_telemetry_misconfigured').pipe(
      Effect.annotateLogs({
        setting: 'SENTRY_DSN',
      }),
      Effect.as(Context.empty()),
    );
  }),
);

/**
 * Exports each request's telemetry to the Sentry project of its `SENTRY_DSN` ({@link RequestTelemetry}), through the
 * platform's HTTP client; without a DSN a request exports nothing.
 */
export const sentryTelemetryLayer = Layer.effect(RequestTelemetry, Effect.map(Effect.context<HttpClient.HttpClient>(), requestTelemetry));
