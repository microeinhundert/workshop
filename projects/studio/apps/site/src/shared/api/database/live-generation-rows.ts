import type { SqlClient } from 'effect/sql/SqlClient';

/**
 * The condition that a row of the `generations` table was not deleted: a generation or group whose record is not a
 * tombstone. It is the one place a statement outside the migrations spells a stored status, written as text and not
 * bound, so SQLite matches it with the condition of the partial index `generations_images`.
 */
export const liveGenerationRows = (sql: SqlClient) => {
  return sql`status <> 'Deleted'`;
};
