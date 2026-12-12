import { Schema } from 'effect';

/**
 * The id of a Sentry project, the last path segment of its DSN: decimal digits.
 */
export const SentryProjectIdSchema = Schema.String.pipe(Schema.brand('SentryProjectId'));

/**
 * The id of a Sentry project.
 */
export type SentryProjectId = typeof SentryProjectIdSchema.Type;

/**
 * The id the sender gives an event: 32 lowercase hexadecimal digits.
 */
export const SentryEventIdSchema = Schema.String.pipe(Schema.brand('SentryEventId'));

/**
 * The id of an event.
 */
export type SentryEventId = typeof SentryEventIdSchema.Type;

/**
 * The id of a trace: 32 lowercase hexadecimal digits.
 */
export const SentryTraceIdSchema = Schema.String.pipe(Schema.brand('SentryTraceId'));

/**
 * The id of a trace.
 */
export type SentryTraceId = typeof SentryTraceIdSchema.Type;

/**
 * The id of a span: 16 lowercase hexadecimal digits.
 */
export const SentrySpanIdSchema = Schema.String.pipe(Schema.brand('SentrySpanId'));

/**
 * The id of a span.
 */
export type SentrySpanId = typeof SentrySpanIdSchema.Type;

/**
 * The id the application gives the user an event happened for.
 */
export const SentryUserIdSchema = Schema.String.pipe(Schema.brand('SentryUserId'));

/**
 * The id of a user.
 */
export type SentryUserId = typeof SentryUserIdSchema.Type;
