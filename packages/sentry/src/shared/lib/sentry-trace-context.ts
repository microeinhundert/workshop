import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Cause, Context, Duration, Exit, Formatter, Function, Match, Option, pipe, Predicate, Record, Schema, Struct, type Tracer, Tuple } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import type { DynamicSamplingContext } from '#src/shared/lib/sentry-dynamic-sampling-context.ts';
import type { SentrySpanStatus, SentryTraceContext } from '#src/shared/lib/sentry-event.ts';
import { SentrySpanIdSchema, SentryTraceIdSchema } from '#src/shared/lib/sentry-ids.ts';
import { IncomingSamplingContext, isTransactionSpan, type TransactionSpan } from '#src/shared/lib/sentry-span.ts';

/**
 * The span attribute that names a span's operation, as Sentry groups spans by it.
 */
export const SENTRY_OP_ATTRIBUTE = 'sentry.op';

/**
 * Where the spans this package records come from, as Sentry's `origin` names it.
 */
export const SENTRY_SPAN_ORIGIN = 'auto.effect';

/**
 * The operation of a span without a `sentry.op` attribute, by its kind; an internal span has none.
 */
const OPERATIONS_BY_KIND = LookupTable.make<Tracer.SpanKind, Option.Option<string>>({
  client: Option.some('http.client'),
  consumer: Option.some('queue.process'),
  internal: Option.none(),
  producer: Option.some('queue.publish'),
  server: Option.some('http.server'),
});

/**
 * The fields a sampling context takes from the client rather than the trace.
 */
export interface SamplingContextBase {
  readonly environment: Option.Option<string>;
  readonly publicKey: string;
  readonly release: Option.Option<string>;
}

/**
 * A time of the tracer's clock, in nanoseconds, as the seconds Sentry reads.
 */
export const secondsOf = (nanos: bigint) => {
  return Duration.toSeconds(Duration.nanos(nanos));
};

/**
 * How a span ended: `ok` for a success, `cancelled` for an interruption alone, and `internal_error` for any failure.
 */
export const statusOf = (exit: Exit.Exit<unknown, unknown>): SentrySpanStatus => {
  if (Exit.isSuccess(exit)) {
    return 'ok';
  }

  if (Cause.hasInterruptsOnly(exit.cause)) {
    return 'cancelled';
  }

  return 'internal_error';
};

/**
 * The operation of a span: its `sentry.op` attribute, else the one of its kind.
 */
export const operationOf = (span: Tracer.NativeSpan) => {
  return pipe(
    Option.fromUndefinedOr(span.attributes.get(SENTRY_OP_ATTRIBUTE)),
    Option.filter(Predicate.isString),
    Option.orElse(() => {
      return OPERATIONS_BY_KIND.get(span.kind);
    }),
  );
};

/**
 * A span attribute as JSON: a string, finite number or boolean as it is, anything else as its text.
 */
const attributeValueOf = Match.type<unknown>().pipe(
  Match.when(Predicate.isString, Function.identity<Schema.Json>),
  Match.when(Predicate.isBoolean, Function.identity<Schema.Json>),
  Match.when(Schema.is(Schema.Finite), (finite): Schema.Json => {
    return finite;
  }),
  Match.orElse((other): Schema.Json => {
    return Formatter.format(other);
  }),
);

/**
 * The attributes of a span as JSON: strings, finite numbers and booleans as they are, anything else as its text.
 */
export const spanDataOf = (span: Tracer.NativeSpan): (typeof Schema.JsonObject)['Type'] => {
  return pipe(
    Array.fromIterable(span.attributes),
    Array.map(([key, value]) => {
      return Tuple.make(key, attributeValueOf(value));
    }),
    Record.fromEntries,
  );
};

/**
 * The parent of a span Effect started; an external span has none the program knows.
 */
const parentOf = Match.type<Tracer.AnySpan>().pipe(
  Match.tag('Span', (native) => {
    return native.parent;
  }),
  Match.tag('ExternalSpan', Function.constant(Option.none<Tracer.AnySpan>())),
  Match.exhaustive,
);

/**
 * The trace context of an event captured in a span: its trace, its own id and its parent's.
 */
export const traceContextOf = (span: Tracer.AnySpan): SentryTraceContext => {
  const parentSpanId = pipe(
    parentOf(span),
    Option.map((parent) => {
      return SentrySpanIdSchema.make(parent.spanId);
    }),
  );

  return {
    ...optionalField('parentSpanId', parentSpanId),
    spanId: SentrySpanIdSchema.make(span.spanId),
    traceId: SentryTraceIdSchema.make(span.traceId),
  };
};

/**
 * What the sampling context of a transaction's trace adds: the draw and rate it was sampled with, and its name.
 */
const transactionFieldsOf = (span: TransactionSpan) => {
  return {
    sampleRand: String(span.transaction.sampleRand),
    sampleRate: String(span.transaction.sampleRate),
    transaction: span.transaction.name,
  };
};

/**
 * The sampling context this service fixes for a trace: the client's fields, the span's decision and, for a span of a
 * transaction, the draw, rate and name it was sampled with.
 */
const ownSamplingContextOf = (span: Tracer.AnySpan, base: SamplingContextBase): DynamicSamplingContext => {
  const own: DynamicSamplingContext = {
    ...optionalField('environment', base.environment),
    ...optionalField('release', base.release),
    publicKey: base.publicKey,
    sampled: String(span.sampled),
    traceId: SentryTraceIdSchema.make(span.traceId),
  };

  if (!isTransactionSpan(span)) {
    return own;
  }

  return Struct.assign(own, transactionFieldsOf(span));
};

/**
 * The sampling context a service before this one fixed for the trace a span is in.
 */
const incomingSamplingContextOf = (span: Tracer.AnySpan): Option.Option<DynamicSamplingContext> => {
  if (isTransactionSpan(span)) {
    return span.transaction.incoming;
  }

  return Context.get(span.annotations, IncomingSamplingContext);
};

/**
 * The sampling context of the trace a span is in: the one a service
 * before it fixed, else the one this service sampled it with.
 */
export const samplingContextOf = (span: Tracer.AnySpan, base: SamplingContextBase): DynamicSamplingContext => {
  return Option.getOrElse(incomingSamplingContextOf(span), () => {
    return ownSamplingContextOf(span, base);
  });
};
