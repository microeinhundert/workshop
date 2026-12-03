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
 * The names of the tables a SQLite or D1 database holds, in order.
 */
export const tableNames = Effect.fn('tableNames')(function* (sql: SqlClient) {
  const rows = yield* findAll({
    execute: () => {
      return sql`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`;
    },
    Request: Schema.Void,
    Result: NameRowSchema,
  })();

  return Array.map(rows, Struct.get('name'));
});
