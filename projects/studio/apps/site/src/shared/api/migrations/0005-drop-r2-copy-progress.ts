import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * Drops the progress table migration 0004 created for the one-time copy of the R2 JSON records into the database.
 */
const dropR2CopyProgressTable = (sql: SqlClient) => {
  return sql`DROP TABLE r2_copy_progress`;
};

/**
 * Drop R2 copy progress: the copy has run on the hosted Site and no code reads or writes the table.
 */
export const dropR2CopyProgressMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [dropR2CopyProgressTable(sqlClient)];
});
