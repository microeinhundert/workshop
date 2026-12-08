import type { Effect } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import type { SqlError } from 'effect/sql/SqlError';
import type { Statement } from 'effect/sql/Statement';

/**
 * Runs statements as one atomic unit: all of them apply, or none does. D1 runs them as one batch, a SQLite file in one
 * transaction. They answer the rows of each statement, in the order of the statements.
 */
export type AtomicStatements = (statements: readonly Statement<unknown>[]) => Effect.Effect<readonly (readonly unknown[])[], SqlError>;

/**
 * The database records are written through: the SQL client every statement runs on, and the atomic runner for a write
 * that changes several rows together.
 */
export interface RecordDatabase {
  readonly atomically: AtomicStatements;
  readonly sql: SqlClient;
}
