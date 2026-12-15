import { Array, Match, Predicate, Record, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import type { Fragment } from 'effect/sql/Statement';

import { type GenerationRecord, GenerationRecordSchema, isListedRecord, isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { GroupStatusSchema } from '#src/features/generations/model/group-status.ts';
import { ListedGenerationSchema, ListedGroupSchema } from '#src/features/generations/model/listed-generations.ts';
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

/**
 * The top-level fields of a listed record, as a generation card, a group card and a history entry decode them: the keys
 * of `ListedGenerationSchema` and `ListedGroupSchema`, so a field a listing schema gains is selected without a second
 * list.
 */
const LISTED_FIELDS = Array.dedupe([...Record.keys(ListedGenerationSchema.fields), ...Record.keys(ListedGroupSchema.fields)]);

/**
 * The fields of the input a listing selects: the keys of the input of `ListedGenerationSchema` and of
 * `ListedGroupSchema`, so an input field either card gains is selected without a second list.
 */
const LISTED_INPUT_FIELDS = Array.dedupe([...Record.keys(ListedGenerationSchema.fields.input.schema.fields), ...Record.keys(ListedGroupSchema.fields.input.schema.fields)]);

/**
 * The name and value of one field of a `json_object` call: the field is written as a JSON key, followed by what
 * selects its value.
 */
const objectEntry = (sql: SqlClient, key: string, value: Fragment) => {
  return sql`${sql.literal(`'${key}'`)}, ${value}`;
};

/**
 * What selects the value of a stored body's field below the given JSON path.
 */
const bodyField = (sql: SqlClient, path: string, key: string) => {
  return sql`json_extract(body, ${sql.literal(`'${path}.${key}'`)})`;
};

/**
 * The input a listing selects: only its listed fields, and none for a record without an input object.
 */
const listedInput = (sql: SqlClient) => {
  const entries = Array.map(LISTED_INPUT_FIELDS, (key) => {
    return objectEntry(sql, key, bodyField(sql, '$.input', key));
  });

  return sql`CASE WHEN json_type(body, '$.input') = 'object' THEN json_patch('{}', json_object(${sql.csv(entries)})) END`;
};

/**
 * The body a listing selects: only the fields its cards and history entries decode (the favorite time of the
 * `favorited_at` column included), with the input cut to the fields of its card, so the rest of a stored record never
 * leaves the database. The merge patch drops each field the record lacks.
 */
export const listedBody = (sql: SqlClient) => {
  const entries = Array.map(LISTED_FIELDS, (key) => {
    const value = Match.value(key).pipe(
      Match.when('favoritedAt', (): Fragment => {
        return sql`favorited_at`;
      }),
      Match.when('input', (): Fragment => {
        return listedInput(sql);
      }),
      Match.orElse((): Fragment => {
        return bodyField(sql, '$', key);
      }),
    );

    return objectEntry(sql, key, value);
  });

  return sql`json_patch('{}', json_object(${sql.csv(entries)}))`;
};
