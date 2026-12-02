import { Array } from 'effect';

import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';

/**
 * The database with every atomic write failing at its last statement, after the ones before it ran, so a test sees
 * whether the write applies as one unit.
 */
export const failingLastWrite = (database: RecordDatabase): RecordDatabase => {
  return {
    atomically: (statements) => {
      return database.atomically(Array.append(Array.dropRight(statements, 1), database.sql`INSERT INTO missing_table VALUES (1)`));
    },
    sql: database.sql,
  };
};
