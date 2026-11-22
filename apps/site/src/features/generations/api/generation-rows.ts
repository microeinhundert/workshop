import { Array, DateTime, Effect, Option, Predicate, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { type GenerationRecord, GenerationRecordSchema, isListedRecord, isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import type { Page } from '#src/shared/model/operation.ts';

/**
 * Records listed per page, matching the gallery and history page size.
 */
export const PAGE_LIMIT = 50;

/**
 * A generation or group record encoded as the JSON text of its row.
 */
export const RecordBodySchema = Schema.fromJsonString(GenerationRecordSchema);

/**
 * Encodes a record as the JSON text of its row.
 */
const encodeBody = Schema.encodeEffect(RecordBodySchema);

/**
 * Encodes the listing flag as the integer bit SQLite and D1 bind in the `is_listed` column.
 */
const encodeListed = Schema.encodeEffect(Schema.BooleanFromBit);

/**
 * The `group_id` column a record's row starts with: the group of a member, none for a group or a generation alone.
 */
const groupColumn = (record: GenerationRecord) => {
  if (!isSingleGeneration(record) || Predicate.isUndefined(record.groupId)) {
    return {};
  }

  return {
    groupId: record.groupId,
  };
};

/**
 * The row of a record: its keys, the columns listings filter and order by and its group, all derived from the
 * record, and its encoded body.
 */
export const recordRow = Effect.fnUntraced(function* (userId: string, record: GenerationRecord) {
  return {
    ...groupColumn(record),
    body: yield* encodeBody(record),
    created: DateTime.formatIso(record.created),
    draftId: record.draftId,
    isListed: yield* encodeListed(isListedRecord(record)),
    kind: isSingleGeneration(record) ? 'generation' : 'group',
    requestId: record.requestId,
    status: record.status,
    userId,
  };
});

/**
 * A record row decoded into its record, with the keys a listing continues after.
 */
export const RecordRowSchema = Schema.Struct({
  body: RecordBodySchema,
  draftId: Schema.String,
  requestId: Schema.String,
});

/**
 * The record body a read selects: the stored body with the favorite time of its `favorited_at` column and the group of
 * its `group_id` column, each of which the merge patch leaves out while its column is empty.
 */
export const recordBody = (sql: SqlClient) => {
  return sql`json_patch(body, json_object('favoritedAt', favorited_at, 'groupId', group_id))`;
};

/**
 * One page of decoded rows: at most a page of records, and the cursor after the last one, as the listing writes it,
 * when more rows follow.
 */
export const pageOf = <Row extends typeof RecordRowSchema.Type>(rows: readonly Row[], cursorAfter: (row: Row) => string): Page<GenerationRecord> => {
  const items = Array.take(rows, PAGE_LIMIT);

  return {
    items: Array.map(items, (row) => {
      return row.body;
    }),
    nextCursor: Option.filter(Option.map(Array.last(items), cursorAfter), () => {
      return rows.length > PAGE_LIMIT;
    }),
  };
};
