import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The progress table of the one-time copy of the R2 JSON records into the database: one row whose body holds the
 * listing cursor the copy continues after, whether it finished, and its counts and unconvertible records so far.
 */
const r2CopyProgressTable = (sql: SqlClient) => {
  return sql`CREATE TABLE r2_copy_progress (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    body TEXT NOT NULL
  )`;
};

/**
 * R2 copy progress: the table `studio-db copy-r2` persists its cursor and totals in, so an interrupted copy resumes.
 */
export const r2CopyProgressMigration = Effect.gen(function* () {
  const sql = yield* SqlClient;

  return [r2CopyProgressTable(sql)];
});
