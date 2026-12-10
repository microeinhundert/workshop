import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The progress table of the one-time copy of the R2 JSON records into the database: one row whose body held the
 * listing cursor, whether the copy finished, and its counts and unconvertible records. Migration 0005 drops it.
 */
const r2CopyProgressTable = (sql: SqlClient) => {
  return sql`CREATE TABLE r2_copy_progress (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    body TEXT NOT NULL
  )`;
};

/**
 * R2 copy progress: the table the one-time R2 copy persisted its cursor and totals in. Applied on the hosted Site, so
 * it stays in the list; migration 0005 drops the table.
 */
export const r2CopyProgressMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [r2CopyProgressTable(sqlClient)];
});
