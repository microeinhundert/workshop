import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

import type { MigrationModule } from '#src/shared/api/database/schema-migration-list.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';
import { memoryDatabase } from '#tests/helpers/memory-database.ts';
import { tableNames } from '#tests/helpers/table-names.ts';

/**
 * A migration that creates one table.
 */
const CREATE_NOTES: MigrationModule = {
  id: 1,
  name: 'notes',
  statements: Effect.gen(function* () {
    const sqlClient = yield* SqlClient;

    return [sqlClient`CREATE TABLE notes (id TEXT PRIMARY KEY)`];
  }),
};

/**
 * A migration whose second statement fails after its first created a table.
 */
const BROKEN_TAGS: MigrationModule = {
  id: 2,
  name: 'tags',
  statements: Effect.gen(function* () {
    const sqlClient = yield* SqlClient;

    return [sqlClient`CREATE TABLE tags (id TEXT PRIMARY KEY)`, sqlClient`INSERT INTO missing_table VALUES (1)`];
  }),
};

/**
 * A migrator over a fresh in-memory database that applies the given migrations.
 */
const migratorWith = Effect.fn('migratorWith')(function* (migrations: readonly MigrationModule[]) {
  const database = yield* memoryDatabase;

  return {
    migrator: new SqlSchemaMigrator({
      atomically: (statements) => {
        return database.sql.withTransaction(
          Effect.forEach(
            statements,
            (statement) => {
              return statement;
            },
            {
              concurrency: 1,
              discard: true,
            },
          ),
        );
      },
      migrations,
      sql: database.sql,
    }),
    sql: database.sql,
  };
});

describe('SQL schema migrator', () => {
  it.effect('reports every migration as pending on an empty database', () => {
    return Effect.gen(function* () {
      const { migrator } = yield* migratorWith([CREATE_NOTES]);

      const status = yield* migrator.status;

      assert.deepStrictEqual(status, {
        applied: [],
        pending: [
          {
            id: 1,
            name: 'notes',
          },
        ],
      });
    });
  });

  it.effect('reads the status of an empty database without creating the ledger', () => {
    return Effect.gen(function* () {
      const { migrator, sql } = yield* migratorWith([CREATE_NOTES]);

      yield* migrator.status;

      const tables = yield* tableNames(sql);

      assert.deepStrictEqual(tables, []);
    });
  });

  it.effect('applies the pending migrations and records them as applied', () => {
    return Effect.gen(function* () {
      const { migrator, sql } = yield* migratorWith([CREATE_NOTES]);

      const status = yield* migrator.migrate;

      assert.deepStrictEqual(status.pending, []);
      const tables = yield* tableNames(sql);

      assert.includeMembers(tables, ['notes', 'schema_migrations']);
    });
  });

  it.effect('changes nothing when every migration is already applied', () => {
    return Effect.gen(function* () {
      const { migrator } = yield* migratorWith([CREATE_NOTES]);
      const first = yield* migrator.migrate;

      const second = yield* migrator.migrate;

      assert.deepStrictEqual(second, first);
    });
  });

  it.effect('leaves neither the changes nor the ledger row of a migration that fails', () => {
    return Effect.gen(function* () {
      const { migrator, sql } = yield* migratorWith([CREATE_NOTES, BROKEN_TAGS]);

      const failure = yield* Effect.flip(migrator.migrate);

      const tables = yield* tableNames(sql);
      const status = yield* migrator.status;

      assert.strictEqual(failure._tag, 'OperationError');
      assert.notInclude(tables, 'tags');
      assert.deepStrictEqual(Array.map(status.pending, Struct.get('name')), ['tags']);
    });
  });
});
