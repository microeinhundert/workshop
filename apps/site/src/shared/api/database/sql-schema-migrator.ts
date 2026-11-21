import { Array, DateTime, Effect, HashSet, Option, Schema, Struct } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';
import type { SqlError } from 'effect/sql/SqlError';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';
import type { Statement } from 'effect/sql/Statement';

import type { MigrationModule } from '#src/shared/api/database/schema-migration-list.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type Migration, MigrationSchema, type MigrationStatus, type SchemaMigrator } from '#src/shared/model/schema-migrations.ts';

/**
 * Runs statements as one atomic unit: all of them apply, or none does. D1 runs them as one batch, a SQLite file in one
 * transaction.
 */
export type AtomicStatements = (statements: readonly Statement<unknown>[]) => Effect.Effect<unknown, SqlError>;

/**
 * What a migrator works with: the SQL client it reads with, the atomic runner it applies each migration with, and the
 * code's migrations in order.
 */
interface MigratorDatabase {
  readonly atomically: AtomicStatements;
  readonly migrations: readonly MigrationModule[];
  readonly sql: SqlClient;
}

/**
 * The migration's number and name, as the ledger records it.
 */
const migrationOf = (module: MigrationModule): Migration => {
  return Struct.pick(module, ['id', 'name']);
};

/**
 * The code's migrations that the ledger does not list, in order.
 */
const pendingMigrations = (migrations: readonly MigrationModule[], applied: readonly Migration[]) => {
  const appliedIds = HashSet.fromIterable(Array.map(applied, Struct.get('id')));

  return Array.filter(migrations, (module) => {
    return !HashSet.has(appliedIds, module.id);
  });
};

/**
 * The catalog row of a table, as `sqlite_master` lists it on SQLite and D1.
 */
const TableSchema = Schema.Struct({
  name: Schema.String,
});

/**
 * Applies the code's migrations to a SQL database. A ledger table lists every applied migration; each pending
 * migration runs atomically together with the ledger row that records it, so a failed migration leaves neither its
 * changes nor its row behind, and a concurrent run of the same migration fails instead of applying it twice. Reading
 * the status writes nothing: before the first migration creates the ledger, every migration is pending.
 */
export class SqlSchemaMigrator implements SchemaMigrator {
  readonly database: MigratorDatabase;

  /**
   * Whether the database holds the ledger table yet, read from the schema catalog without writing.
   */
  readonly hasLedger = Effect.fnUntraced(
    {
      self: this,
    },
    function* () {
      const { sql } = this.database;

      const ledger = yield* findOneOption({
        execute: () => {
          return sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'`;
        },
        Request: Schema.Void,
        Result: TableSchema,
      })();

      return Option.isSome(ledger);
    },
  );

  /**
   * The ledger rows, in order, decoded through the migration schema; none while the ledger does not exist.
   */
  readonly appliedMigrations = Effect.fnUntraced(
    {
      self: this,
    },
    function* () {
      const { sql } = this.database;
      const hasLedger = yield* this.hasLedger();

      if (!hasLedger) {
        return [];
      }

      return yield* findAll({
        execute: () => {
          return sql`SELECT id, name FROM schema_migrations ORDER BY id`;
        },
        Request: Schema.Void,
        Result: MigrationSchema,
      })();
    },
  );

  /**
   * Applies one migration together with its ledger row.
   */
  readonly apply = Effect.fnUntraced(
    {
      self: this,
    },
    function* (module: MigrationModule) {
      const { atomically, sql } = this.database;
      const statements = yield* module.statements.pipe(Effect.provideService(SqlClient, sql));
      const now = yield* DateTime.now;
      const appliedAt = DateTime.formatIso(now);

      yield* atomically(
        Array.append(
          statements,
          sql`INSERT INTO schema_migrations ${sql.insert({
            ...migrationOf(module),
            appliedAt,
          })}`,
        ),
      );
    },
  );

  /**
   * Creates the ledger table unless it exists.
   */
  readonly createLedger = Effect.suspend(() => {
    return this.database.sql`CREATE TABLE IF NOT EXISTS schema_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)`;
  });

  /**
   * The applied and pending migrations.
   */
  readonly readStatus = Effect.fnUntraced(
    {
      self: this,
    },
    function* () {
      const applied = yield* this.appliedMigrations();

      return {
        applied,
        pending: Array.map(pendingMigrations(this.database.migrations, applied), migrationOf),
      } satisfies MigrationStatus;
    },
  );

  /**
   * Creates the ledger, applies every pending migration in order and answers the resulting status.
   */
  readonly migrate = Effect.gen(
    {
      self: this,
    },
    function* () {
      yield* this.createLedger;
      const applied = yield* this.appliedMigrations();
      yield* Effect.forEach(pendingMigrations(this.database.migrations, applied), this.apply, {
        concurrency: 1,
        discard: true,
      });

      return yield* this.readStatus();
    },
  ).pipe(Effect.mapError(failure), Effect.withSpan('SchemaMigrator.migrate'));

  /**
   * Compares the applied migrations with the code's.
   */
  readonly status = Effect.suspend(() => {
    return this.readStatus();
  }).pipe(Effect.mapError(failure), Effect.withSpan('SchemaMigrator.status'));

  /**
   * Binds the migrator to a database's SQL client, atomic runner and migrations.
   */
  constructor(database: MigratorDatabase) {
    this.database = database;
  }
}
