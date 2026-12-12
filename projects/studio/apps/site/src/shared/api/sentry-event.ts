import { Schema } from 'effect';

/**
 * The id Sentry gives an event: 32 hexadecimal digits, chosen by the sender.
 */
export const SentryEventIdSchema = Schema.String.pipe(Schema.brand('SentryEventId'));

/**
 * The id of the trace a Sentry event belongs to: 32 hexadecimal digits.
 */
export const SentryTraceIdSchema = Schema.String.pipe(Schema.brand('SentryTraceId'));

/**
 * The id of the span a Sentry event happened in: 16 hexadecimal digits.
 */
export const SentrySpanIdSchema = Schema.String.pipe(Schema.brand('SentrySpanId'));

/**
 * The trace and span a Sentry event belongs to, under the key names Sentry reads.
 */
const SentryTraceContextSchema = Schema.Struct({
  spanId: SentrySpanIdSchema,
  traceId: SentryTraceIdSchema,
}).pipe(
  Schema.encodeKeys({
    spanId: 'span_id',
    traceId: 'trace_id',
  }),
);

/**
 * An error event as the Site sends it to Sentry: the error's type, the request's annotations as tags and the trace it
 * happened in, never the error's message or stack.
 */
const SentryEventSchema = Schema.Struct({
  contexts: Schema.Struct({
    trace: Schema.optionalKey(SentryTraceContextSchema),
  }),
  eventId: SentryEventIdSchema,
  exception: Schema.Struct({
    values: Schema.Array(
      Schema.Struct({
        type: Schema.String,
      }),
    ),
  }),
  level: Schema.Literal('error'),
  platform: Schema.Literal('javascript'),
  tags: Schema.Record(Schema.String, Schema.String),
  timestamp: Schema.Finite,
}).pipe(
  Schema.encodeKeys({
    eventId: 'event_id',
  }),
);

/**
 * An error event to send to Sentry.
 */
export type SentryEvent = typeof SentryEventSchema.Type;

/**
 * The header of an envelope that carries one event, which repeats the event's id.
 */
const SentryEnvelopeHeaderSchema = Schema.Struct({
  eventId: SentryEventIdSchema,
}).pipe(
  Schema.encodeKeys({
    eventId: 'event_id',
  }),
);

/**
 * The header of the one item an envelope carries: an event.
 */
const SentryItemHeaderSchema = Schema.Struct({
  type: Schema.Literal('event'),
});

/**
 * The three lines of an envelope that carries one event: the envelope header, the item header and the event, each as
 * JSON text.
 */
const SentryEnvelopeLinesSchema = Schema.Tuple([Schema.fromJsonString(SentryEnvelopeHeaderSchema), Schema.fromJsonString(SentryItemHeaderSchema), Schema.fromJsonString(SentryEventSchema)]);

/**
 * Encodes the lines of an envelope.
 */
const encodeEnvelopeLines = Schema.encodeEffect(SentryEnvelopeLinesSchema);

/**
 * Encodes an event as the lines of the envelope that carries it.
 */
export const envelopeLinesOf = (event: SentryEvent) => {
  return encodeEnvelopeLines([
    {
      eventId: event.eventId,
    },
    {
      type: 'event',
    },
    event,
  ]);
};
