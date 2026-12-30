import { Array, Data, Effect, Function, Match, pipe, Schema } from 'effect';

import { DynamicSamplingContextSchema } from '#src/shared/lib/sentry-dynamic-sampling-context.ts';
import { type SentryEvent, SentryEventSchema } from '#src/shared/lib/sentry-event.ts';
import { SentryEventIdSchema } from '#src/shared/lib/sentry-ids.ts';
import { type SentryLog, SentryLogSchema } from '#src/shared/lib/sentry-log.ts';
import { scrubPayload, type SentryScrubber } from '#src/shared/lib/sentry-scrub.ts';
import { SentrySdkSchema } from '#src/shared/lib/sentry-sdk.ts';

/**
 * The content type of an envelope request.
 */
export const SENTRY_ENVELOPE_CONTENT_TYPE = 'application/x-sentry-envelope';

/**
 * The content type of a log item's payload.
 */
const LOG_ITEMS_CONTENT_TYPE = 'application/vnd.sentry.items.log+json';

/**
 * The header of an envelope: the event it carries, the client
 * that sent it, when, and the sampling context of its trace.
 */
const SentryEnvelopeHeaderSchema = Schema.Struct({
  eventId: Schema.optionalKey(SentryEventIdSchema),
  sdk: SentrySdkSchema,
  sentAt: Schema.String,
  trace: Schema.optionalKey(DynamicSamplingContextSchema),
}).pipe(
  Schema.encodeKeys({
    eventId: 'event_id',
    sentAt: 'sent_at',
  }),
);

/**
 * The header of an envelope.
 */
type SentryEnvelopeHeader = typeof SentryEnvelopeHeaderSchema.Type;

/**
 * One item of an envelope: an error or message event, a transaction, or a batch of logs.
 */
export type SentryEnvelopeItem = Data.TaggedEnum<{
  readonly Event: {
    readonly event: SentryEvent;
  };
  readonly Logs: {
    readonly logs: readonly SentryLog[];
  };
  readonly Transaction: {
    readonly event: SentryEvent;
  };
}>;

/**
 * The constructors of the items of an envelope.
 */
export const SentryEnvelopeItem = Data.taggedEnum<SentryEnvelopeItem>();

/**
 * A header and the items it sends together in one request.
 */
export interface SentryEnvelope {
  readonly header: SentryEnvelopeHeader;
  readonly items: readonly SentryEnvelopeItem[];
}

/**
 * The category Sentry counts and rate-limits a kind of item by.
 */
export const SentryDataCategorySchema = Schema.Literals(['error', 'log_item', 'transaction']);

/**
 * The category Sentry counts and rate-limits a kind of item by.
 */
export type SentryDataCategory = typeof SentryDataCategorySchema.Type;

/**
 * The category Sentry rate-limits an item by.
 */
export const dataCategoryOf = (item: SentryEnvelopeItem): SentryDataCategory => {
  return Match.valueTags(item, {
    Event: Function.constant<SentryDataCategory>('error'),
    Logs: Function.constant<SentryDataCategory>('log_item'),
    Transaction: Function.constant<SentryDataCategory>('transaction'),
  });
};

/**
 * The header of one item: what it holds and, for a batch, how many items and in which content type.
 */
const SentryItemHeaderSchema = Schema.Struct({
  contentType: Schema.optionalKey(Schema.String),
  itemCount: Schema.optionalKey(Schema.Finite),
  type: Schema.Literals(['event', 'log', 'transaction']),
}).pipe(
  Schema.encodeKeys({
    contentType: 'content_type',
    itemCount: 'item_count',
  }),
);

/**
 * A batch of logs, with what Sentry may derive from the request
 * that carries it, which it reads in batches of version 2.
 */
const SentryLogBatchSchema = Schema.Struct({
  ingestSettings: Schema.Struct({
    inferIp: Schema.Literal('never'),
    inferUserAgent: Schema.Literal('never'),
  }).pipe(
    Schema.encodeKeys({
      inferIp: 'infer_ip',
      inferUserAgent: 'infer_user_agent',
    }),
  ),
  items: Schema.Array(SentryLogSchema),
  version: Schema.Literal(2),
}).pipe(
  Schema.encodeKeys({
    ingestSettings: 'ingest_settings',
  }),
);

/**
 * Writes an item header as a JSON line.
 */
const encodeItemHeaderLine = Schema.encodeEffect(Schema.fromJsonString(SentryItemHeaderSchema));

/**
 * Writes a scrubbed payload as a JSON line.
 */
const encodePayloadLine = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * Writes the header of an envelope in the key names Sentry reads.
 */
const encodeHeader = Schema.encodeEffect(SentryEnvelopeHeaderSchema);

/**
 * Writes an event or transaction in the key names Sentry reads.
 */
const encodeEvent = Schema.encodeEffect(SentryEventSchema);

/**
 * Writes a batch of logs in the key names Sentry reads.
 */
const encodeLogs = Schema.encodeEffect(SentryLogBatchSchema);

/**
 * The header of an envelope as a JSON line, scrubbed.
 */
const headerLine = Effect.fnUntraced(function* (header: SentryEnvelopeHeader, scrubber: SentryScrubber) {
  const encoded = yield* encodeHeader(header);

  return yield* encodePayloadLine(scrubPayload(encoded, scrubber));
});

/**
 * An event or transaction as a JSON line, scrubbed.
 */
const eventLine = Effect.fnUntraced(function* (event: SentryEvent, scrubber: SentryScrubber) {
  const encoded = yield* encodeEvent(event);

  return yield* encodePayloadLine(scrubPayload(encoded, scrubber));
});

/**
 * A batch of logs as a JSON line, scrubbed.
 */
const logsLine = Effect.fnUntraced(function* (logs: readonly SentryLog[], scrubber: SentryScrubber) {
  const encoded = yield* encodeLogs({
    ingestSettings: {
      inferIp: 'never',
      inferUserAgent: 'never',
    },
    items: logs,
    version: 2,
  });

  return yield* encodePayloadLine(scrubPayload(encoded, scrubber));
});

/**
 * The item header and the payload of an event or transaction, each as a JSON line.
 */
const eventLines = (type: 'event' | 'transaction', event: SentryEvent, scrubber: SentryScrubber) => {
  return Effect.all(
    [
      encodeItemHeaderLine({
        type,
      }),
      eventLine(event, scrubber),
    ],
    {
      concurrency: 1,
    },
  );
};

/**
 * The item header and the payload of a batch of logs, each as a JSON line.
 */
const logsLines = (logs: readonly SentryLog[], scrubber: SentryScrubber) => {
  return Effect.all(
    [
      encodeItemHeaderLine({
        contentType: LOG_ITEMS_CONTENT_TYPE,
        itemCount: logs.length,
        type: 'log',
      }),
      logsLine(logs, scrubber),
    ],
    {
      concurrency: 1,
    },
  );
};

/**
 * The item header and the payload of one item, each as a JSON line.
 */
const itemLines = (item: SentryEnvelopeItem, scrubber: SentryScrubber) => {
  return Match.valueTags(item, {
    Event: ({ event }) => {
      return eventLines('event', event, scrubber);
    },
    Logs: ({ logs }) => {
      return logsLines(logs, scrubber);
    },
    Transaction: ({ event }) => {
      return eventLines('transaction', event, scrubber);
    },
  });
};

/**
 * The body of an envelope request: its header, then each item's header and payload, one JSON
 * document a line. Every text of the header and the payloads is scrubbed here, whatever put it
 * there, but for what the program says of itself; the header of an item holds none of the program's.
 */
export const encodeEnvelope = Effect.fnUntraced(function* (envelope: SentryEnvelope, scrubber: SentryScrubber) {
  const header = yield* headerLine(envelope.header, scrubber);

  const items = yield* Effect.forEach(
    envelope.items,
    (item) => {
      return itemLines(item, scrubber);
    },
    {
      concurrency: 1,
    },
  );

  return pipe(Array.prepend(Array.flatten(items), header), Array.join('\n'));
});
