import { Predicate, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { type GenerationRecord, GenerationRecordSchema, isListedRecord, isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { GroupStatusSchema } from '#src/features/generations/model/group-status.ts';
import { DraftIdSchema, RequestIdSchema, type UserId, UserIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A generation or group record encoded as the JSON text of its row.
 */
export const RecordBodySchema = Schema.fromJsonString(GenerationRecordSchema);

/**
 * The columns a record's row is written with, encoded for SQL: the body as JSON text, the creation time as ISO text,
 * the status as one a generation or a group can have, and whether listings show the record as the 0 or 1 of its INTEGER
 * column, since SQLite stores no booleans and a driver may refuse to bind one.
 */
const RecordColumnsSchema = Schema.Struct({
  body: RecordBodySchema,
  created: Schema.DateTimeUtcFromString,
  draftId: DraftIdSchema,
  groupId: Schema.optionalKey(RequestIdSchema),
  isListed: Schema.BooleanFromBit,
  kind: Schema.Literals(['generation', 'group']),
  requestId: RequestIdSchema,
  status: Schema.Union([GenerationStatusSchema, GroupStatusSchema]),
  userId: UserIdSchema,
});

/**
 * Encodes a record's columns for SQL.
 */
const encodeColumns = Schema.encodeEffect(RecordColumnsSchema);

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
 * The row of a record, encoded through `RecordColumnsSchema`: its keys, the columns listings filter and order by and
 * its group, all derived from the record, and its body.
 */
export const recordRow = (userId: UserId, record: GenerationRecord) => {
  return encodeColumns({
    ...groupColumn(record),
    body: record,
    created: record.created,
    draftId: record.draftId,
    isListed: isListedRecord(record),
    kind: isSingleGeneration(record) ? 'generation' : 'group',
    requestId: record.requestId,
    status: record.status,
    userId,
  });
};

/**
 * A record row decoded into its record.
 */
export const RecordRowSchema = Schema.Struct({
  body: RecordBodySchema,
});

/**
 * The record body a read selects: the stored body with the favorite time of its `favorited_at` column and the group of
 * its `group_id` column, each of which the merge patch leaves out while its column is empty.
 */
export const recordBody = (sql: SqlClient) => {
  return sql`json_patch(body, json_object('favoritedAt', favorited_at, 'groupId', group_id))`;
};
