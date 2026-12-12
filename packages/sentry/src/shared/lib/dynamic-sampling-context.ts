import { Array, Function, Option, pipe, Record, Schema, String, Tuple } from 'effect';

import { SentryTraceIdSchema } from '#src/shared/lib/sentry-ids.ts';

/**
 * The prefix of the baggage entries Sentry reads.
 */
const SENTRY_BAGGAGE_PREFIX = 'sentry-';

/**
 * What a trace was sampled with, carried with it in the envelope header and the `baggage` header so every service of
 * the trace samples it alike.
 */
export const DynamicSamplingContextSchema = Schema.Struct({
  environment: Schema.optionalKey(Schema.String),
  publicKey: Schema.String,
  release: Schema.optionalKey(Schema.String),
  sampled: Schema.optionalKey(Schema.String),
  sampleRand: Schema.optionalKey(Schema.String),
  sampleRate: Schema.optionalKey(Schema.String),
  traceId: SentryTraceIdSchema,
  transaction: Schema.optionalKey(Schema.String),
}).pipe(
  Schema.encodeKeys({
    publicKey: 'public_key',
    sampleRand: 'sample_rand',
    sampleRate: 'sample_rate',
    traceId: 'trace_id',
  }),
);

/**
 * What a trace was sampled with.
 */
export type DynamicSamplingContext = typeof DynamicSamplingContextSchema.Type;

/**
 * Writes a sampling context in the key names Sentry reads.
 */
const encodeContext = Schema.encodeOption(DynamicSamplingContextSchema);

/**
 * Reads a sampling context from the key names Sentry writes.
 */
const decodeContext = Schema.decodeUnknownOption(DynamicSamplingContextSchema);

/**
 * Reads an encoded sampling context as the plain string map its baggage entries are written from.
 */
const readEntries = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.String));

/**
 * Decodes a percent-encoded baggage key or value, or nothing when it is malformed.
 */
const decodeComponent = Option.liftThrowable(decodeURIComponent);

/**
 * The `baggage` header value of a sampling context: one `sentry-` entry per field.
 */
export const baggageOf = (context: DynamicSamplingContext) => {
  return pipe(
    encodeContext(context),
    Option.flatMap(readEntries),
    Option.map((encoded) => {
      return pipe(
        Record.toEntries(encoded),
        Array.sortWith(([key]) => {
          return key;
        }, String.Order),
        Array.map(([key, value]) => {
          return `${SENTRY_BAGGAGE_PREFIX}${key}=${encodeURIComponent(value)}`;
        }),
        Array.join(','),
      );
    }),
    Option.getOrElse(Function.constant('')),
  );
};

/**
 * The key and value of one `sentry-` baggage entry, without the prefix; nothing for any other entry.
 */
const sentryEntryOf = (entry: string): Option.Option<Option.Option<readonly [string, string]>> => {
  const trimmed = String.trim(entry);

  const separator = String.indexOf(trimmed, '=');

  if (!String.startsWith(trimmed, SENTRY_BAGGAGE_PREFIX) || Option.isNone(separator)) {
    return Option.some(Option.none());
  }

  const key = pipe(trimmed, String.slice(SENTRY_BAGGAGE_PREFIX.length, separator.value));

  return pipe(
    decodeComponent(pipe(trimmed, String.slice(separator.value + 1))),
    Option.map((value) => {
      return Option.some(Tuple.make(key, value));
    }),
  );
};

/**
 * The sampling context of a `baggage` header, when its `sentry-` entries name at least a trace id and a public key and
 * all of them decode.
 */
export const dynamicSamplingContextOfBaggage = (baggage: string) => {
  return pipe(
    String.split(baggage, ','),
    Array.map(sentryEntryOf),
    Option.all,
    Option.map((entries) => {
      return Record.fromEntries(Array.getSomes(entries));
    }),
    Option.flatMap(decodeContext),
  );
};
