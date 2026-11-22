import { Array, Effect, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

/**
 * The names of the indexes a table was given by the migrations, in alphabetical order; SQLite's automatic indexes of
 * primary keys are left out.
 */
export const indexNames = Effect.fn('indexNames')(function* (sql: SqlClient, table: string) {
  const rows = yield* sql<{
    readonly name: string;
  }>`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ${table} AND sql IS NOT NULL ORDER BY name`;

  return Array.map(rows, Struct.get('name'));
});
