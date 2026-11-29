import { Schema } from 'effect';

import { FilterRuleSchema } from '#src/shared/model/eligibility.ts';
import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { SnapshotFiltersSchema } from '#src/shared/model/snapshot-filters.ts';
import { SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * Where a search starts: after the page whose cursor it names, or at its first page, under the filters.
 */
export const SnapshotSearchStartSchema = Schema.Struct({
  cursor: Schema.optionalKey(SnapshotCursorSchema),
  filters: SnapshotFiltersSchema,
});

/**
 * Where a search starts, as {@link SnapshotSearchStartSchema} decodes it.
 */
export type SnapshotSearchStart = typeof SnapshotSearchStartSchema.Type;

/**
 * What a search looked at to make its page: how many candidates it judged, how many each rule dropped (every rule,
 * with zeros), whether it stopped on its request budget while the provider had more, and how many requests it made.
 */
export const SnapshotScanSchema = Schema.Struct({
  candidates: Schema.Int,
  dropped: Schema.Record(FilterRuleSchema, Schema.Int),
  isBudgetSpent: Schema.Boolean,
  requests: Schema.Int,
});

/**
 * What a search looked at, as {@link SnapshotScanSchema} decodes it.
 */
export type SnapshotScan = typeof SnapshotScanSchema.Type;

/**
 * One page of a search: the snapshots that passed its filters, ranked, what the search scanned to find them, and the
 * cursor of the next page while the provider has more.
 */
export const SnapshotPageSchema = Schema.Struct({
  nextCursor: Schema.optionalKey(SnapshotCursorSchema),
  scan: SnapshotScanSchema,
  snapshots: Schema.Array(SnapshotSchema),
});

/**
 * One page of a search, as {@link SnapshotPageSchema} decodes it.
 */
export type SnapshotPage = typeof SnapshotPageSchema.Type;
