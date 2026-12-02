import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The correction attempts table: one row per submitted automatic correction, keyed by its own request and naming the
 * requested output whose verification budget it spent.
 */
const correctionAttemptsTable = (sql: SqlClient) => {
  return sql`CREATE TABLE correction_attempts (
    user_id TEXT NOT NULL,
    draft_id TEXT NOT NULL,
    request_id TEXT NOT NULL,
    root_draft_id TEXT NOT NULL,
    root_request_id TEXT NOT NULL,
    PRIMARY KEY (user_id, draft_id, request_id)
  )`;
};

/**
 * The index a reservation counts the attempts of one requested output through.
 */
const correctionAttemptsRootIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX correction_attempts_root ON correction_attempts (user_id, root_draft_id, root_request_id)`;
};

/**
 * Correction attempts: the verification budget each Walk through and verify output has spent.
 */
export const correctionAttemptsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [correctionAttemptsTable(sqlClient), correctionAttemptsRootIndex(sqlClient)];
});
