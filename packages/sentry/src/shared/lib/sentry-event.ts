import { Schema } from 'effect';

import { SentryEventIdSchema, SentrySpanIdSchema, SentryTraceIdSchema, SentryUserIdSchema } from '#src/shared/lib/sentry-ids.ts';
import { SentrySdkSchema } from '#src/shared/lib/sentry-sdk.ts';

/**
 * How severe an event is.
 */
export const SentryLevelSchema = Schema.Literals(['fatal', 'error', 'warning', 'info', 'debug']);

/**
 * How severe an event is.
 */
export type SentryLevel = typeof SentryLevelSchema.Type;

/**
 * One frame of a stack trace.
 */
export const SentryStackFrameSchema = Schema.Struct({
  colno: Schema.optionalKey(Schema.Finite),
  filename: Schema.optionalKey(Schema.String),
  function: Schema.optionalKey(Schema.String),
  inApp: Schema.optionalKey(Schema.Boolean),
  lineno: Schema.optionalKey(Schema.Finite),
}).pipe(
  Schema.encodeKeys({
    inApp: 'in_app',
  }),
);

/**
 * One frame of a stack trace.
 */
export type SentryStackFrame = typeof SentryStackFrameSchema.Type;

/**
 * How an exception reached Sentry, and whether the program handled it.
 */
export const SentryMechanismSchema = Schema.Struct({
  handled: Schema.Boolean,
  type: Schema.String,
});

/**
 * How an exception reached Sentry.
 */
export type SentryMechanism = typeof SentryMechanismSchema.Type;

/**
 * One exception of an event: its type, its text and where it was thrown.
 */
export const SentryExceptionSchema = Schema.Struct({
  mechanism: Schema.optionalKey(SentryMechanismSchema),
  stacktrace: Schema.optionalKey(
    Schema.Struct({
      frames: Schema.Array(SentryStackFrameSchema),
    }),
  ),
  type: Schema.String,
  value: Schema.optionalKey(Schema.String),
});

/**
 * One exception of an event.
 */
export type SentryException = typeof SentryExceptionSchema.Type;

/**
 * Something that happened before an event, recorded to explain it.
 */
export const SentryBreadcrumbSchema = Schema.Struct({
  category: Schema.optionalKey(Schema.String),
  data: Schema.optionalKey(Schema.JsonObject),
  level: Schema.optionalKey(SentryLevelSchema),
  message: Schema.optionalKey(Schema.String),
  timestamp: Schema.Finite,
  type: Schema.optionalKey(Schema.String),
});

/**
 * Something that happened before an event.
 */
export type SentryBreadcrumb = typeof SentryBreadcrumbSchema.Type;

/**
 * The user an event happened for.
 */
export const SentryUserSchema = Schema.Struct({
  email: Schema.optionalKey(Schema.String),
  id: Schema.optionalKey(SentryUserIdSchema),
  ipAddress: Schema.optionalKey(Schema.String),
  username: Schema.optionalKey(Schema.String),
}).pipe(
  Schema.encodeKeys({
    ipAddress: 'ip_address',
  }),
);

/**
 * The user an event happened for.
 */
export type SentryUser = typeof SentryUserSchema.Type;

/**
 * How a span ended.
 */
export const SentrySpanStatusSchema = Schema.Literals(['ok', 'cancelled', 'internal_error']);

/**
 * How a span ended.
 */
export type SentrySpanStatus = typeof SentrySpanStatusSchema.Type;

/**
 * The span an event happened in, or the root span of a transaction.
 */
export const SentryTraceContextSchema = Schema.Struct({
  data: Schema.optionalKey(Schema.JsonObject),
  op: Schema.optionalKey(Schema.String),
  origin: Schema.optionalKey(Schema.String),
  parentSpanId: Schema.optionalKey(SentrySpanIdSchema),
  spanId: SentrySpanIdSchema,
  status: Schema.optionalKey(SentrySpanStatusSchema),
  traceId: SentryTraceIdSchema,
}).pipe(
  Schema.encodeKeys({
    parentSpanId: 'parent_span_id',
    spanId: 'span_id',
    traceId: 'trace_id',
  }),
);

/**
 * The span an event happened in.
 */
export type SentryTraceContext = typeof SentryTraceContextSchema.Type;

/**
 * A child span of a transaction.
 */
export const SentrySpanSchema = Schema.Struct({
  data: Schema.optionalKey(Schema.JsonObject),
  description: Schema.optionalKey(Schema.String),
  op: Schema.optionalKey(Schema.String),
  origin: Schema.optionalKey(Schema.String),
  parentSpanId: Schema.optionalKey(SentrySpanIdSchema),
  spanId: SentrySpanIdSchema,
  startTimestamp: Schema.Finite,
  status: Schema.optionalKey(SentrySpanStatusSchema),
  timestamp: Schema.Finite,
  traceId: SentryTraceIdSchema,
}).pipe(
  Schema.encodeKeys({
    parentSpanId: 'parent_span_id',
    spanId: 'span_id',
    startTimestamp: 'start_timestamp',
    traceId: 'trace_id',
  }),
);

/**
 * A child span of a transaction.
 */
export type SentrySpan = typeof SentrySpanSchema.Type;

/**
 * The contexts of an event: the trace it happened in, and any others by name.
 */
export const SentryContextsSchema = Schema.StructWithRest(
  Schema.Struct({
    trace: Schema.optionalKey(SentryTraceContextSchema),
  }),
  [Schema.JsonObject],
);

/**
 * The contexts of an event.
 */
export type SentryContexts = typeof SentryContextsSchema.Type;

/**
 * An error, message or transaction event, as Sentry's event payload holds it.
 */
export const SentryEventSchema = Schema.Struct({
  breadcrumbs: Schema.optionalKey(
    Schema.Struct({
      values: Schema.Array(SentryBreadcrumbSchema),
    }),
  ),
  contexts: Schema.optionalKey(SentryContextsSchema),
  environment: Schema.optionalKey(Schema.String),
  eventId: SentryEventIdSchema,
  exception: Schema.optionalKey(
    Schema.Struct({
      values: Schema.Array(SentryExceptionSchema),
    }),
  ),
  extra: Schema.optionalKey(Schema.JsonObject),
  fingerprint: Schema.Array(Schema.String).pipe(Schema.optionalKey),
  level: Schema.optionalKey(SentryLevelSchema),
  logger: Schema.optionalKey(Schema.String),
  message: Schema.optionalKey(
    Schema.Struct({
      formatted: Schema.String,
    }),
  ),
  platform: Schema.Literal('javascript'),
  release: Schema.optionalKey(Schema.String),
  sdk: Schema.optionalKey(SentrySdkSchema),
  serverName: Schema.optionalKey(Schema.String),
  spans: Schema.Array(SentrySpanSchema).pipe(Schema.optionalKey),
  startTimestamp: Schema.optionalKey(Schema.Finite),
  tags: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  timestamp: Schema.Finite,
  transaction: Schema.optionalKey(Schema.String),
  type: Schema.optionalKey(Schema.Literal('transaction')),
  user: Schema.optionalKey(SentryUserSchema),
}).pipe(
  Schema.encodeKeys({
    eventId: 'event_id',
    serverName: 'server_name',
    startTimestamp: 'start_timestamp',
  }),
);

/**
 * An error, message or transaction event.
 */
export type SentryEvent = typeof SentryEventSchema.Type;
