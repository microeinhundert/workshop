import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The drafts table: one row per draft, keyed by its id.
 */
const draftsTable = (sql: SqlClient) => {
  return sql`CREATE TABLE drafts (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    body TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
  )`;
};

/**
 * The generations table: one row per generation or group record, with the columns listings filter by.
 */
const generationsTable = (sql: SqlClient) => {
  return sql`CREATE TABLE generations (
    user_id TEXT NOT NULL,
    draft_id TEXT NOT NULL,
    request_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('generation', 'group')),
    status TEXT NOT NULL,
    is_listed INTEGER NOT NULL,
    body TEXT NOT NULL,
    PRIMARY KEY (user_id, draft_id, request_id)
  )`;
};

/**
 * The index the generation listing reads listed generations in key order through.
 */
const generationsListedIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_listed ON generations (user_id, is_listed, draft_id, request_id)`;
};

/**
 * The preview dimensions table: the width and height of each version of a result preview.
 */
const previewDimensionsTable = (sql: SqlClient) => {
  return sql`CREATE TABLE preview_dimensions (
    user_id TEXT NOT NULL,
    draft_id TEXT NOT NULL,
    request_id TEXT NOT NULL,
    version TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    PRIMARY KEY (user_id, draft_id, request_id, version)
  )`;
};

/**
 * The credentials table: one sealed provider key per user and provider.
 */
const credentialsTable = (sql: SqlClient) => {
  return sql`CREATE TABLE credentials (
    user_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    data TEXT NOT NULL,
    iv TEXT NOT NULL,
    PRIMARY KEY (user_id, provider)
  )`;
};

/**
 * The tables of every record Studio stores: drafts, generation and group records, preview dimensions and sealed
 * credentials. Each row keys its owner's user id, derives the columns queries filter and order by from its record,
 * and keeps the whole record, encoded by the record's Schema, in `body`.
 */
export const recordsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [draftsTable(sqlClient), generationsTable(sqlClient), generationsListedIndex(sqlClient), previewDimensionsTable(sqlClient), credentialsTable(sqlClient)];
});
