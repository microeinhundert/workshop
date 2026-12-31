import { Schema } from 'effect';

import { PageIdSchema } from '#src/shared/model/page-id.ts';

/**
 * One change of a document, as the tool `db_write` takes it. A document that
 * is there is changed or deleted only on the version that somebody read.
 */
const DatabaseWriteSchema = Schema.Union([
  Schema.Struct({
    ifVersion: Schema.Int,
    op: Schema.Literal('delete'),
    path: Schema.String,
  }),
  Schema.Struct({
    data: Schema.JsonObject,
    op: Schema.Literal('set'),
    path: Schema.String,
  }),
  Schema.Struct({
    data: Schema.JsonObject,
    ifVersion: Schema.Int,
    op: Schema.Literal('update'),
    path: Schema.String,
  }),
]);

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
