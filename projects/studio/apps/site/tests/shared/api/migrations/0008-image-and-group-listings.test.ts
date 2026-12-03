import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema, Struct } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { migratedDatabase } from '#tests/helpers/memory-database.ts';

/**
 * A row of `sqlite_master` read for the statement that created it.
 */
const StatementRowSchema = Schema.Struct({
  sql: Schema.String,
});

describe('Image and group listings migration', () => {
  it.effect('indexes the live individual generations and the listed groups with partial indexes, newest first', () => {
    return Effect.gen(function* () {
      const database = yield* migratedDatabase;

      const indexes = yield* findAll({
        execute: () => {
          return database.sql`SELECT sql FROM sqlite_master WHERE type = 'index' AND name IN ('generations_groups', 'generations_images') ORDER BY name`;
        },
        Request: Schema.Void,
        Result: StatementRowSchema,
      })();

      assert.deepStrictEqual(Array.map(indexes, Struct.get('sql')), [
        "CREATE INDEX generations_groups ON generations (user_id, is_listed, created, draft_id, request_id) WHERE kind = 'group'",
        "CREATE INDEX generations_images ON generations (user_id, created, draft_id, request_id) WHERE kind = 'generation' AND status <> 'Deleted'",
      ]);
    });
  });
});
