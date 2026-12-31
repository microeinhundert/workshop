import { Array, Effect, Schema } from 'effect';

import { type PageId, PageIdSchema } from '#src/shared/model/page-id.ts';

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
 * How many changes one call of `db_write` takes.
 */
const WRITES_AT_ONCE = 50;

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

/**
 * The calls that store these changes, in as few as the tool takes them in.
 */
export const databaseCallTexts = (writes: readonly DatabaseWrite[], slug: PageId) => {
  return Effect.forEach(
    Array.chunksOf(writes, WRITES_AT_ONCE),
    (ops) => {
      return databaseCallText({
        ops,
        slug,
      });
    },
    {
      concurrency: 1,
    },
  );
};
