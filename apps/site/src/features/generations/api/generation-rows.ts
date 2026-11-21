import { Array, Option, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { type GenerationRecord, GenerationRecordSchema } from '#src/features/generations/model/generation-record.ts';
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
 * A record row decoded into its record, with the keys a listing continues after.
 */
export const RecordRowSchema = Schema.Struct({
  body: RecordBodySchema,
  draftId: Schema.String,
  requestId: Schema.String,
});

/**
 * The record body a read selects: the stored body with the favorite time of its `favorited_at` column, which the merge
 * patch leaves out while the column is empty.
 */
export const recordBody = (sql: SqlClient) => {
  return sql`json_patch(body, json_object('favoritedAt', favorited_at))`;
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
