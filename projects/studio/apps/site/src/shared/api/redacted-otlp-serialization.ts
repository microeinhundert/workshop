import { Array, Effect, HashSet, Layer } from 'effect';
import { type OtlpLogger, type OtlpResource, OtlpSerialization, type OtlpTracer } from 'effect/observability';

/**
 * The attributes Effect's OTLP exporters write for a failure that may carry URLs, payloads or credentials: its
 * message and its stack. Its type (`exception.type`) is kept.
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
 * The attributes of a span, event or log record without the unsent ones.
 */
const sentAttributes = (attributes: readonly OtlpResource.KeyValue[]) => {
  return Array.filter(attributes, ({ key }) => {
    return !HashSet.has(UNSENT_ATTRIBUTES, key);
  });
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
