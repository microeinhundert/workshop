import { Schema } from 'effect';

import { PageIdSchema } from '#src/shared/model/page-id.ts';

/**
 * One change of a document, as the tool `db_write` takes it.
 */
const DatabaseWriteSchema = Schema.Struct({
  data: Schema.optionalKey(Schema.JsonObject),
  ifVersion: Schema.optionalKey(Schema.Int),
  op: Schema.Literals(['delete', 'set', 'update']),
  path: Schema.String,
});

/**
 * One change of a document, as the tool `db_write` takes it.
 */
export type DatabaseWrite = typeof DatabaseWriteSchema.Type;

/**
 * What a session hands to the tool `db_write`, as the text it reads.
 */
export const databaseCallText = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      ops: Schema.Array(DatabaseWriteSchema),
      slug: PageIdSchema,
    }),
  ),
);
