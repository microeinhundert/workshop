import { Schema } from 'effect';

/**
 * Number of members of a generation group in each status.
 */
export const GroupCountsSchema = Schema.Struct({
  active: Schema.Int,
  deleted: Schema.Int,
  failed: Schema.Int,
  queued: Schema.Int,
  ready: Schema.Int,
  unknown: Schema.Int,
});

/**
 * Number of members of a generation group in each status.
 */
export type GroupCounts = typeof GroupCountsSchema.Type;
