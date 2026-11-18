import { Schema } from 'effect';

/**
 * Number of members of a bulk generation in each status.
 */
export const BulkCountsSchema = Schema.Struct({
  active: Schema.Int,
  deleted: Schema.Int,
  failed: Schema.Int,
  queued: Schema.Int,
  ready: Schema.Int,
  unknown: Schema.Int,
});

/**
 * Number of members of a bulk generation in each status.
 */
export type BulkCounts = typeof BulkCountsSchema.Type;

/**
 * The prompt shown for a generation and where it came from.
 */
export const PromptDetailsSchema = Schema.Struct({
  source: Schema.Literals(['submitted', 'unavailable']),
  text: Schema.String,
});

/**
 * The prompt shown for a generation and where it came from.
 */
export type PromptDetails = typeof PromptDetailsSchema.Type;

/**
 * Whether the user has connected an image provider credential.
 */
export const ConnectionStateSchema = Schema.Struct({ connected: Schema.Boolean });

/**
 * Whether the user has connected an image provider credential.
 */
export type ConnectionState = typeof ConnectionStateSchema.Type;
