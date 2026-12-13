import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';
import { memoryDatabase } from '#tests/helpers/memory-database.ts';

/**
 * The migration introducing the hold field on live and snapshotted drafts.
 */
const MIGRATION_ID = 16;

describe('Draft hold migration', () => {
  it.effect('initializes drafts and group snapshots with a JSON false hold', () => {
    return Effect.gen(function* () {
      const database = yield* memoryDatabase;

      const earlier = new SqlSchemaMigrator({
        atomically: database.atomically,
        migrations: Array.filter(SCHEMA_MIGRATIONS, ({ id }) => {
          return id < MIGRATION_ID;
        }),
        sql: database.sql,
      });

      yield* earlier.migrate;
      yield* database.sql`INSERT INTO drafts (user_id, id, body) VALUES ('owner', 'draft', '{}')`;
      yield* database.sql`INSERT INTO generations (user_id, draft_id, request_id, kind, status, is_listed, created, body)
        VALUES ('owner', 'draft', 'group', 'group', 'Empty', 0, '2026-01-01', '{"input":{}}')`;
      yield* database.migrator.migrate;

      const rows = yield* findAll({
        execute: () => {
          return database.sql`SELECT json_type(body, '$.held') AS held FROM drafts
            UNION ALL SELECT json_type(body, '$.input.held') AS held FROM generations`;
        },
        Request: Schema.Void,
        Result: Schema.Struct({
          held: Schema.NullOr(Schema.String),
        }),
      })();

      assert.deepStrictEqual(rows, [{ held: 'false' }, { held: 'false' }]);
    });
  });
});
