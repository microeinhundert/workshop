import { Array, Option, pipe, String, type Tracer } from 'effect';

import { type SentrySpanId, SentrySpanIdSchema, type SentryTraceId, SentryTraceIdSchema } from '#src/shared/lib/sentry-ids.ts';

/**
 * The name of the header that carries a trace from one service to the next.
 */
export const SENTRY_TRACE_HEADER = 'sentry-trace';

/**
 * The name of the header that carries a trace's sampling context.
 */
export const BAGGAGE_HEADER = 'baggage';

/**
 * A `sentry-trace` value: a trace id of 32 hex digits, a span id of 16 and an optional sampling flag.
 */
const SENTRY_TRACE_PATTERN = /^[ \t]*([0-9a-f]{32})-([0-9a-f]{16})(?:-([01]))?[ \t]*$/u;

/**
 * What a `sentry-trace` header names: the trace and the span to continue, and the decision of the service before,
 * `none` when it left the decision to this one.
 */
export interface SentryTraceHeader {
  readonly sampled: Option.Option<boolean>;
  readonly spanId: SentrySpanId;
  readonly traceId: SentryTraceId;
}

/**
 * The trace a `sentry-trace` header names, when it is well formed.
 */
export const parseSentryTrace = (value: string): Option.Option<SentryTraceHeader> => {
  return pipe(
    value,
    String.match(SENTRY_TRACE_PATTERN),
    Option.flatMap((groups) => {
      return Option.all({
        sampled: Option.some(
          pipe(
            Array.get(groups, 3),
            Option.flatMap(Option.fromUndefinedOr),
            Option.map((flag) => {
              return flag === '1';
            }),
          ),
        ),
        spanId: Option.map(Array.get(groups, 2), (spanId) => {
          return SentrySpanIdSchema.make(spanId);
        }),
        traceId: Option.map(Array.get(groups, 1), (traceId) => {
          return SentryTraceIdSchema.make(traceId);
        }),
      });
    }),
  );
};

/**
 * The `sentry-trace` header value of a span.
 */
export const sentryTraceOf = (span: Tracer.AnySpan) => {
  return `${span.traceId}-${span.spanId}-${span.sampled ? '1' : '0'}`;
};
