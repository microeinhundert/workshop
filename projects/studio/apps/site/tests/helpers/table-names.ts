import { Array, Effect, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

/**
 * The names of the tables a SQLite or D1 database holds, in order.
 */
export const tableNames = Effect.fn('tableNames')(function* (sql: SqlClient) {
  const rows = yield* sql<{
    readonly name: string;
  }>`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`;

  return Array.map(rows, Struct.get('name'));
});
