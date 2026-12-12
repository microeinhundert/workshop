import { LookupTable } from '@microeinhundert/effect-kit';
import { Formatter, Match, Predicate, Schema } from 'effect';

import { SentrySpanIdSchema, SentryTraceIdSchema } from '#src/shared/lib/sentry-ids.ts';

/**
 * The value of a log attribute, with the type Sentry reads it as.
 */
export const SentryLogAttributeSchema = Schema.Union([
  Schema.Struct({
    type: Schema.Literal('string'),
    value: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal('integer'),
    value: Schema.Finite,
  }),
  Schema.Struct({
    type: Schema.Literal('double'),
    value: Schema.Finite,
  }),
  Schema.Struct({
    type: Schema.Literal('boolean'),
    value: Schema.Boolean,
  }),
]);

/**
 * The value of a log attribute.
 */
export type SentryLogAttribute = typeof SentryLogAttributeSchema.Type;

/**
 * How severe a log is, in Sentry's names.
 */
export const SentryLogLevelSchema = Schema.Literals(['trace', 'debug', 'info', 'warn', 'error', 'fatal']);

/**
 * How severe a log is.
 */
export type SentryLogLevel = typeof SentryLogLevelSchema.Type;

/**
 * One structured log, as an item of a log envelope item holds it.
 */
export const SentryLogSchema = Schema.Struct({
  attributes: Schema.Record(Schema.String, SentryLogAttributeSchema),
  body: Schema.String,
  level: SentryLogLevelSchema,
  severityNumber: Schema.Finite,
  spanId: Schema.optionalKey(SentrySpanIdSchema),
  timestamp: Schema.Finite,
  traceId: SentryTraceIdSchema,
}).pipe(
  Schema.encodeKeys({
    severityNumber: 'severity_number',
    spanId: 'span_id',
    traceId: 'trace_id',
  }),
);

/**
 * One structured log.
 */
export type SentryLog = typeof SentryLogSchema.Type;

/**
 * The OpenTelemetry severity number of each level, the lowest of its range.
 */
export const SEVERITY_NUMBERS = LookupTable.make<SentryLogLevel, number>({
  debug: 5,
  error: 17,
  fatal: 21,
  info: 9,
  trace: 1,
  warn: 13,
});

/**
 * A value as a log attribute: numbers as integers or doubles, and anything that is no string, number or boolean as its
 * text.
 */
export const logAttribute = Match.type<unknown>().pipe(
  Match.when(Predicate.isString, (text): SentryLogAttribute => {
    return {
      type: 'string',
      value: text,
    };
  }),
  Match.when(Predicate.isBoolean, (flag): SentryLogAttribute => {
    return {
      type: 'boolean',
      value: flag,
    };
  }),
  Match.when(Schema.is(Schema.Int), (integer): SentryLogAttribute => {
    return {
      type: 'integer',
      value: integer,
    };
  }),
  Match.when(Schema.is(Schema.Finite), (number): SentryLogAttribute => {
    return {
      type: 'double',
      value: number,
    };
  }),
  Match.orElse((other): SentryLogAttribute => {
    return {
      type: 'string',
      value: Formatter.format(other),
    };
  }),
);
