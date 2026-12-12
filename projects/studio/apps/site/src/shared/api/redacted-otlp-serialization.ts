import { Array, Effect, HashSet, Layer, Result } from 'effect';
import { type OtlpLogger, type OtlpResource, OtlpSerialization, type OtlpTracer } from 'effect/observability';

import { exportedErrorName } from '#src/shared/lib/reported-errors.ts';

/**
 * The attributes Effect's OTLP exporters write for a failure that may carry URLs, payloads or credentials: its
 * message and its stack. Its type (`exception.type`) is sent as {@link exportedErrorName} names it.
 */
const UNSENT_ATTRIBUTES = HashSet.make('exception.message', 'exception.stacktrace');

/**
 * One span as Effect's OTLP tracer exports it.
 */
type OtlpSpan = OtlpTracer.ScopeSpan['spans'][number];

/**
 * One log record as Effect's OTLP logger exports it.
 */
type OtlpLogRecord = NonNullable<OtlpLogger.LogsData['resourceLogs'][number]['scopeLogs'][number]['logRecords']>[number];

/**
 * The attribute that names a failure's type.
 */
const EXCEPTION_TYPE = 'exception.type';

/**
 * An attribute as it is sent: none for an unsent one, a failure's type named by {@link exportedErrorName}, and any
 * other attribute unchanged.
 */
const requireSentAttribute = (attribute: OtlpResource.KeyValue): Result.Result<OtlpResource.KeyValue, void> => {
  if (HashSet.has(UNSENT_ATTRIBUTES, attribute.key)) {
    return Result.failVoid;
  }

  if (attribute.key !== EXCEPTION_TYPE) {
    return Result.succeed(attribute);
  }

  return Result.succeed({
    key: EXCEPTION_TYPE,
    value: {
      stringValue: exportedErrorName(attribute.value.stringValue ?? ''),
    },
  });
};

/**
 * The attributes of a span, event or log record as they are sent.
 */
const sentAttributes = (attributes: readonly OtlpResource.KeyValue[]) => {
  return Array.filterMap(attributes, requireSentAttribute);
};

/**
 * A span without its failure's message: its status keeps its code only, and its exception events keep their type.
 */
const redactedSpan = (span: OtlpSpan) => {
  return {
    ...span,
    events: Array.map(span.events, (event) => {
      return {
        ...event,
        attributes: sentAttributes(event.attributes),
      };
    }),
    status: {
      code: span.status.code,
    },
  };
};

/**
 * A log record without its cause's message and stack.
 */
const redactedLogRecord = (logRecord: OtlpLogRecord) => {
  return {
    ...logRecord,
    attributes: sentAttributes(logRecord.attributes),
  };
};

/**
 * Traces without any failure's message.
 */
const redactedTraces = (data: OtlpTracer.TraceData) => {
  return {
    resourceSpans: Array.map(data.resourceSpans, (resourceSpan) => {
      return {
        ...resourceSpan,
        scopeSpans: Array.map(resourceSpan.scopeSpans, (scopeSpan) => {
          return {
            ...scopeSpan,
            spans: Array.map(scopeSpan.spans, redactedSpan),
          };
        }),
      };
    }),
  };
};

/**
 * Logs without any cause's message or stack.
 */
const redactedLogs = (data: OtlpLogger.LogsData) => {
  return {
    resourceLogs: Array.map(data.resourceLogs, (resourceLog) => {
      return {
        ...resourceLog,
        scopeLogs: Array.map(resourceLog.scopeLogs, (scopeLog) => {
          return {
            ...scopeLog,
            logRecords: Array.map(scopeLog.logRecords ?? [], redactedLogRecord),
          };
        }),
      };
    }),
  };
};

/**
 * OTLP/HTTP JSON bodies, as `OtlpSerialization.layerJson` writes them, of telemetry that leaves the Worker for a third
 * party: a failure's message and stack stay out of every span and log record, since they may carry URLs, payloads or
 * credentials, while its type, status code and trace ids remain.
 */
export const redactedOtlpSerialization = Layer.effect(
  OtlpSerialization.OtlpSerialization,
  Effect.gen(function* () {
    const otlpSerialization = yield* OtlpSerialization.OtlpSerialization;

    return OtlpSerialization.OtlpSerialization.of({
      logs: (data) => {
        return otlpSerialization.logs(redactedLogs(data));
      },
      metrics: otlpSerialization.metrics,
      traces: (data) => {
        return otlpSerialization.traces(redactedTraces(data));
      },
    });
  }),
).pipe(Layer.provide(OtlpSerialization.layerJson));
