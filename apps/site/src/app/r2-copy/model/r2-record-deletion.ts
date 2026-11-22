import { Array, Option, Schema } from 'effect';

import { type R2RecordKey, R2RecordKeySchema } from '#src/app/r2-copy/model/r2-record-keys.ts';

/**
 * How a deletion request treats the record keys it lists: a dry run only answers them, a delete removes them.
 */
export const R2DeletionModeSchema = Schema.Literals(['dry-run', 'delete']);

/**
 * The query of `POST /admin/delete-r2-records`: its mode and the listing cursor the page continues after, absent for
 * the first page.
 */
export const R2DeletionQuerySchema = Schema.Struct({
  cursor: Schema.optionalKey(Schema.String),
  mode: R2DeletionModeSchema,
});

/**
 * The query of one deletion page.
 */
export type R2DeletionQuery = typeof R2DeletionQuerySchema.Type;

/**
 * How many R2 JSON records of each kind a page or a whole run matched: sealed BFL keys, drafts, generation and group
 * records under `jobs/`, and cached preview dimensions.
 */
export const R2RecordCountsSchema = Schema.Struct({
  credentials: Schema.Int,
  drafts: Schema.Int,
  jobs: Schema.Int,
  previewDimensions: Schema.Int,
});

/**
 * How many R2 JSON records of each kind were matched.
 */
export type R2RecordCounts = typeof R2RecordCountsSchema.Type;

/**
 * One page of a deletion run, as `POST /admin/delete-r2-records` answers it: the record keys the page matched, their
 * counts by kind, whether they were deleted, and the cursor of the next page while the listing goes on.
 */
export const R2DeletionPageSchema = Schema.Struct({
  counts: R2RecordCountsSchema,
  isDeleted: Schema.Boolean,
  keys: Schema.Array(Schema.String),
  nextCursor: Schema.optionalKey(Schema.String),
});

/**
 * One page of a deletion run.
 */
export type R2DeletionPage = typeof R2DeletionPageSchema.Type;

/**
 * No records of any kind: where a run's counts start.
 */
export const NO_R2_RECORDS: R2RecordCounts = {
  credentials: 0,
  drafts: 0,
  jobs: 0,
  previewDimensions: 0,
};

/**
 * How many of the record keys name a record of the given kind.
 */
const countOf = (keys: readonly R2RecordKey[], kind: R2RecordKey['_tag']) => {
  return Array.filter(keys, R2RecordKeySchema.guards[kind]).length;
};

/**
 * How many records of each kind the given record keys name.
 */
export const recordCountsOf = (keys: readonly R2RecordKey[]): R2RecordCounts => {
  return {
    credentials: countOf(keys, 'Credential'),
    drafts: countOf(keys, 'Draft'),
    jobs: countOf(keys, 'Job'),
    previewDimensions: countOf(keys, 'PreviewDimensions'),
  };
};

/**
 * The sum of two counts, kind by kind.
 */
export const addRecordCounts = (left: R2RecordCounts, right: R2RecordCounts): R2RecordCounts => {
  return {
    credentials: left.credentials + right.credentials,
    drafts: left.drafts + right.drafts,
    jobs: left.jobs + right.jobs,
    previewDimensions: left.previewDimensions + right.previewDimensions,
  };
};

/**
 * How many records the counts hold in all.
 */
export const totalRecords = (counts: R2RecordCounts) => {
  return counts.credentials + counts.drafts + counts.jobs + counts.previewDimensions;
};

/**
 * A whole deletion run, page after page: the record keys it matched, in listing order, and their counts by kind.
 */
export interface R2DeletionRun {
  readonly counts: R2RecordCounts;
  readonly keys: readonly string[];
}

/**
 * A run before its first page.
 */
export const EMPTY_DELETION_RUN: R2DeletionRun = {
  counts: NO_R2_RECORDS,
  keys: [],
};

/**
 * The run with one more page.
 */
export const addDeletionPage = (run: R2DeletionRun, page: R2DeletionPage): R2DeletionRun => {
  return {
    counts: addRecordCounts(run.counts, page.counts),
    keys: [...run.keys, ...page.keys],
  };
};

/**
 * Why a delete may not run after the given dry run, or none when the operator approved exactly the total it matched:
 * no approved total, or one that differs from the dry run's.
 */
export const unapprovedDeletion = (dryRun: R2DeletionRun, approvedTotal: Option.Option<number>): Option.Option<string> => {
  const total = totalRecords(dryRun.counts);

  if (Option.isNone(approvedTotal)) {
    return Option.some(`--delete needs --expected-total with the total of the approved dry run (now ${total})`);
  }

  if (approvedTotal.value !== total) {
    return Option.some(`The dry run matched ${total} records, not the approved ${approvedTotal.value}; nothing was deleted`);
  }

  return Option.none();
};

/**
 * Why a finished delete did not do exactly what the approved dry run listed, or none when it did: it deleted another
 * number of records than the dry run matched, or records still remain afterwards.
 */
export const incompleteDeletion = (dryRun: R2DeletionRun, deleted: R2DeletionRun, remaining: R2DeletionRun): Option.Option<string> => {
  const approved = totalRecords(dryRun.counts);
  const deletedTotal = totalRecords(deleted.counts);

  if (deletedTotal !== approved) {
    return Option.some(`Deleted ${deletedTotal} records, not the approved ${approved}`);
  }

  if (totalRecords(remaining.counts) > 0) {
    return Option.some(`${totalRecords(remaining.counts)} records remain after the delete; run it again after a new dry run`);
  }

  return Option.none();
};
