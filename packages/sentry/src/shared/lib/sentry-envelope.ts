import { Array, Data, Effect, Function, Match, pipe, Schema } from 'effect';

import { DynamicSamplingContextSchema } from '#src/shared/lib/dynamic-sampling-context.ts';
import { type SentryEvent, SentryEventSchema } from '#src/shared/lib/sentry-event.ts';
import { SentryEventIdSchema } from '#src/shared/lib/sentry-ids.ts';
import { type SentryLog, SentryLogSchema } from '#src/shared/lib/sentry-log.ts';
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
 * The header of an envelope: the event it carries, the client that sent it, when, and the sampling context of its
 * trace.
 */
export const SentryEnvelopeHeaderSchema = Schema.Struct({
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
export type SentryEnvelopeHeader = typeof SentryEnvelopeHeaderSchema.Type;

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
 * Writes an envelope header as a JSON line.
 */
const encodeHeaderLine = Schema.encodeEffect(Schema.fromJsonString(SentryEnvelopeHeaderSchema));

/**
 * Writes an item header as a JSON line.
 */
const encodeItemHeaderLine = Schema.encodeEffect(Schema.fromJsonString(SentryItemHeaderSchema));

/**
 * Writes an event or transaction as a JSON line.
 */
const encodeEventLine = Schema.encodeEffect(Schema.fromJsonString(SentryEventSchema));

/**
 * Writes a batch of logs as a JSON line.
 */
const encodeLogsLine = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      items: Schema.Array(SentryLogSchema),
    }),
  ),
);

/**
 * The item header and the payload of an event or transaction, each as a JSON line.
 */
const eventLines = (type: 'event' | 'transaction', event: SentryEvent) => {
  return Effect.all(
    [
      encodeItemHeaderLine({
        type,
      }),
      encodeEventLine(event),
    ],
    {
      concurrency: 1,
    },
  );
};

/**
 * The item header and the payload of a batch of logs, each as a JSON line.
 */
const logsLines = (logs: readonly SentryLog[]) => {
  return Effect.all(
    [
      encodeItemHeaderLine({
        contentType: LOG_ITEMS_CONTENT_TYPE,
        itemCount: logs.length,
        type: 'log',
      }),
      encodeLogsLine({
        items: logs,
      }),
    ],
    {
      concurrency: 1,
    },
  );
};

/**
 * The item header and the payload of one item, each as a JSON line.
 */
const itemLines = (item: SentryEnvelopeItem) => {
  return Match.valueTags(item, {
    Event: ({ event }) => {
      return eventLines('event', event);
    },
    Logs: ({ logs }) => {
      return logsLines(logs);
    },
    Transaction: ({ event }) => {
      return eventLines('transaction', event);
    },
  });
};

/**
 * The body of an envelope request: its header, then each item's header and payload, one JSON document a line.
 */
export const encodeEnvelope = Effect.fnUntraced(function* (envelope: SentryEnvelope) {
  const header = yield* encodeHeaderLine(envelope.header);

  const items = yield* Effect.forEach(envelope.items, itemLines, {
    concurrency: 1,
  });

  return pipe(Array.prepend(Array.flatten(items), header), Array.join('\n'));
});
