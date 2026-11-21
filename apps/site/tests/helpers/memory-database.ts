import { SqliteClient } from '@effect/sql-sqlite-node';
import { Effect, Function, Layer } from 'effect';
import { Reactivity } from 'effect/reactivity';

import { Databases, type StudioDatabase } from '#src/app/request-database.ts';
import { SCHEMA_MIGRATIONS } from '#src/shared/api/database/schema-migration-list.ts';
import { SQL_NAMING } from '#src/shared/api/database/sql-naming.ts';
import { SqlSchemaMigrator } from '#src/shared/api/database/sql-schema-migrator.ts';

/**
 * A fresh in-memory SQLite database with Studio's column naming, closed with the calling scope. Its migrator applies
 * each migration in one transaction, the SQLite counterpart of the single D1 batch the Worker applies it in.
 */
export const memoryDatabase = Effect.gen(function* () {
  const sql = yield* SqliteClient.make({
    ...SQL_NAMING,
    filename: ':memory:',
  }).pipe(Effect.orDie);

  const migrator = new SqlSchemaMigrator({
    atomically: (statements) => {
      return sql.withTransaction(
        Effect.forEach(statements, Function.identity, {
          concurrency: 1,
          discard: true,
        }),
      );
    },
    migrations: SCHEMA_MIGRATIONS,
    sql,
  });

  return {
    migrator,
    sql,
  } satisfies StudioDatabase;
}).pipe(Effect.provideServiceEffect(Reactivity.Reactivity, Reactivity.make));

/**
 * A fresh in-memory database with every migration of the code applied, as a deployed Site has it after
 * `studio-db migrate`.
 */
export const migratedDatabase = Effect.gen(function* () {
  const database = yield* memoryDatabase;
  yield* database.migrator.migrate.pipe(Effect.orDie);

  return database;
});

/**
 * The database opener that opens the given database for every request, in place of the request's D1 binding.
 */
export const openingDatabase = (database: StudioDatabase) => {
  return Layer.succeed(
    Databases,
    Databases.of({
      open: () => {
        return Effect.succeed(database);
      },
    }),
  );
};
