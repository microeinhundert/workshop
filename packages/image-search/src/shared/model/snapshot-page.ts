import { Schema } from 'effect';

import { FilterRuleSchema } from '#src/shared/model/eligibility.ts';
import { SnapshotCursorSchema } from '#src/shared/model/snapshot-cursor.ts';
import { SnapshotProviderFailureReasonSchema } from '#src/shared/model/snapshot-failures.ts';
import { SnapshotFiltersSchema } from '#src/shared/model/snapshot-filters.ts';
import { SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';
import { SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * How many eligible snapshots a page holds at most, and the page size of a search that names none: the search stops asking
 * the providers once it holds that many.
 */
export const PAGE_TARGET = 40;

/**
 * Where a search starts and how large its page is: after the page whose cursor it names, or at its first page, under the
 * filters, with at most `pageSize` snapshots ({@link PAGE_TARGET} when it names none). The cursor of a page continues right
 * after its last snapshot.
 */
export const SnapshotSearchStartSchema = Schema.Struct({
  cursor: Schema.optionalKey(SnapshotCursorSchema),
  filters: SnapshotFiltersSchema,
  pageSize: Schema.optionalKey(
    Schema.Int.check(
      Schema.isBetween({
        maximum: PAGE_TARGET,
        minimum: 1,
      }),
    ),
  ),
});

/**
 * Where a search starts, as {@link SnapshotSearchStartSchema} decodes it.
 */
export type SnapshotSearchStart = typeof SnapshotSearchStartSchema.Type;

/**
 * How one provider answered a page: well (`Ok`), or not at all (`Failed`), with the message that names the provider and
 * the reason, such as a rate limit with the seconds to wait. The other providers' results stay.
 */
export const ProviderStatusSchema = Schema.TaggedUnion({
  Failed: {
    message: Schema.String,
    reason: SnapshotProviderFailureReasonSchema,
  },
  Ok: {},
});

/**
 * How one provider answered a page, as {@link ProviderStatusSchema} decodes it.
 */
export type ProviderStatus = typeof ProviderStatusSchema.Type;

/**
 * A provider and how it answered the page.
 */
export const ProviderScanSchema = Schema.Struct({
  provider: SnapshotProviderNameSchema,
  status: ProviderStatusSchema,
});

/**
 * A provider and how it answered the page, as {@link ProviderScanSchema} decodes it.
 */
export type ProviderScan = typeof ProviderScanSchema.Type;

/**
 * What a search looked at to make its page: how many candidates it judged, how many each rule dropped (every rule,
 * with zeros), whether it stopped on its request budget while a provider had more, how many requests it made (all
 * providers together), whether it stalled (the round the cursor resumes could not be asked, because a provider that formed
 * it was unavailable or rate-limited, so the page took nothing and carries the cursor it was given) and how each provider
 * answered.
 */
export const SnapshotScanSchema = Schema.Struct({
  candidates: Schema.Int,
  dropped: Schema.Record(FilterRuleSchema, Schema.Int),
  isBudgetSpent: Schema.Boolean,
  providers: Schema.Array(ProviderScanSchema),
  requests: Schema.Int,
  stalled: Schema.Boolean,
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
