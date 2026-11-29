import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The generations table with the columns a growing group needs: `created`, which orders a group's members, and
 * `group_id`, the request id of the group a generation belongs to, absent while it belongs to none.
 */
const groupedGenerationsTable = (sql: SqlClient) => {
  return sql`CREATE TABLE grouped_generations (
    user_id TEXT NOT NULL,
    draft_id TEXT NOT NULL,
    request_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('generation', 'group')),
    status TEXT NOT NULL,
    is_listed INTEGER NOT NULL,
    created TEXT NOT NULL,
    group_id TEXT,
    favorited_at TEXT,
    body TEXT NOT NULL,
    PRIMARY KEY (user_id, draft_id, request_id)
  )`;
};

/**
 * Copies every row into the new table, its creation time read from its record.
 */
const copyGenerations = (sql: SqlClient) => {
  return sql`INSERT INTO grouped_generations (user_id, draft_id, request_id, kind, status, is_listed, created, favorited_at, body)
    SELECT user_id, draft_id, request_id, kind, status, is_listed, json_extract(body, '$.created'), favorited_at, body FROM generations`;
};

/**
 * Drops the table the copy replaces, together with its indexes.
 */
const dropGenerations = (sql: SqlClient) => {
  return sql`DROP TABLE generations`;
};

/**
 * Gives the new table the name every query uses.
 */
const renameGroupedGenerations = (sql: SqlClient) => {
  return sql`ALTER TABLE grouped_generations RENAME TO generations`;
};

/**
 * The index the generation listing reads listed generations in key order through.
 */
const generationsListedIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_listed ON generations (user_id, is_listed, draft_id, request_id)`;
};

/**
 * The index the favorites listing reads the favorite generations through, newest favorite first, ties by key.
 */
const generationsFavoritesIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_favorites ON generations (user_id, favorited_at, draft_id, request_id) WHERE favorited_at IS NOT NULL`;
};

/**
 * The index a group's members are read through in the order they were created, ties in the order their rows were
 * written, which every SQLite index ends with.
 */
const generationsGroupMembersIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_group_members ON generations (user_id, draft_id, group_id, created) WHERE group_id IS NOT NULL`;
};

/**
 * Groups: rebuilds the generations table with the creation time and group of every generation, since SQLite cannot
 * add a required column to a table, and restores its indexes beside the one that reads a group's members.
 */
export const groupsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [groupedGenerationsTable(sqlClient), copyGenerations(sqlClient), dropGenerations(sqlClient), renameGroupedGenerations(sqlClient), generationsListedIndex(sqlClient), generationsFavoritesIndex(sqlClient), generationsGroupMembersIndex(sqlClient)];
});
