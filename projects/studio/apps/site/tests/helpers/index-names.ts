import { Array, Effect, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll } from 'effect/sql/SqlSchema';

/**
 * A row of `sqlite_master` read for its name.
 */
const NameRowSchema = Schema.Struct({
  name: Schema.String,
});

/**
 * The names of the indexes a table was given by the migrations, in alphabetical order; SQLite's automatic indexes of
 * primary keys are left out.
 */
export const indexNames = Effect.fn('indexNames')(function* (sql: SqlClient, table: string) {
  const rows = yield* findAll({
    execute: () => {
      return sql`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ${table} AND sql IS NOT NULL ORDER BY name`;
    },
    Request: Schema.Void,
    Result: NameRowSchema,
  })();

  return Array.map(rows, Struct.get('name'));
});
