import { Array, Context, Duration, Effect, ErrorReporter, Exit, Function, Option, Predicate, Record, References, String, Tracer } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { HttpBody } from 'effect/http';
import { OtlpExporter } from 'effect/observability';

import type { SentryProject } from '#src/shared/api/sentry-dsn.ts';
import { envelopeHeaders, envelopeUrl } from '#src/shared/api/sentry-endpoints.ts';
import { envelopeLinesOf, type SentryEvent, SentryEventIdSchema, SentrySpanIdSchema, SentryTraceIdSchema } from '#src/shared/api/sentry-event.ts';
import { isExpectedFailure, type ReportedError, reportedErrorType } from '#src/shared/lib/reported-errors.ts';

/**
 * The longest the request's scope waits, once it closes, for the events still queued to reach Sentry.
 */
const SHUTDOWN_TIMEOUT = Duration.seconds(2);

/**
 * The contexts of an event: the trace of the span the error was reported in, with the trace id at the 32 hexadecimal
 * digits Sentry reads, or none outside a span.
 */
const contextsOf = (report: ReportedError): SentryEvent['contexts'] => {
  return Option.match(Context.getOption(report.fiber.context, Tracer.ParentSpan), {
    onNone: Function.constant({}),
    onSome: (span) => {
      return {
        trace: {
          spanId: SentrySpanIdSchema.make(span.spanId),
          traceId: SentryTraceIdSchema.make(String.padStart(span.traceId, 32, '0')),
        },
      };
    },
  });
};

/**
 * The envelope of one reported error: a fresh event id, the time of the report, the error's type, the string
 * annotations of the reporting fiber as tags and its trace context.
 */
const envelopeOf = Effect.fnUntraced(function* (report: ReportedError) {
  const secureRandom = yield* SecureRandom.SecureRandom;
  const uuid = yield* secureRandom.uuidV4();

  const lines = yield* envelopeLinesOf({
    contexts: contextsOf(report),
    eventId: SentryEventIdSchema.make(String.replaceAll(uuid, '-', '')),
    exception: {
      values: [
        {
          type: reportedErrorType(report.error),
        },
      ],
    },
    level: 'error',
    platform: 'javascript',
    tags: Record.filter(report.fiber.getRef(References.CurrentLogAnnotations), Predicate.isString),
    timestamp: Duration.toSeconds(Duration.nanos(report.timestamp)),
  });

  return Array.join(lines, '\n');
});

/**
 * Sends every reported defect to the project's envelope endpoint as one Sentry event, queued in the scope it is built
 * in and drained when that scope closes. Expected failures ({@link isExpectedFailure}) send nothing, and an event
 * carries the error's type, never its message or stack. An event that cannot be built is dropped and logged as
 * `studio_error_report_dropped`, so reporting never throws into the fiber that reports.
 */
export const sentryErrorReporter = Effect.fnUntraced(function* (project: SentryProject) {
  const secureRandom = yield* SecureRandom.SecureRandom;

  const { push: sendEnvelope } = yield* OtlpExporter.make({
    body: (envelopes: readonly string[]) => {
      return [HttpBody.text(Array.join(envelopes, '\n'), 'application/x-sentry-envelope'), Effect.void];
    },
    exportInterval: SHUTDOWN_TIMEOUT,
    headers: envelopeHeaders(project),
    label: 'SentryEvents',
    maxBatchSize: 1,
    shutdownTimeout: SHUTDOWN_TIMEOUT,
    url: envelopeUrl(project),
  });

  return ErrorReporter.make((report) => {
    if (isExpectedFailure(report)) {
      return;
    }

    const envelope = envelopeOf(report).pipe(
      Effect.provideService(SecureRandom.SecureRandom, secureRandom),
      Effect.tapCause(() => {
        return Effect.logWarning('studio_error_report_dropped');
      }),
      Effect.runSyncExitWith(report.fiber.context),
    );

    if (Exit.isFailure(envelope)) {
      return;
    }

    sendEnvelope(envelope.value);
  });
});
