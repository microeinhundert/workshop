import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The saved snapshots: one row per user and snapshot id with the finder's record of it as JSON, the time its licence
 * was checked, the person's rating (one to five) and notes, and when it was first saved. No bytes are stored.
 */
const snapshotFavoritesTable = (sql: SqlClient) => {
  return sql`CREATE TABLE snapshot_favorites (
    user_id TEXT NOT NULL,
    snapshot_id TEXT NOT NULL,
    snapshot TEXT NOT NULL,
    licence_checked_at TEXT NOT NULL,
    rating INTEGER CHECK (rating BETWEEN 1 AND 5),
    notes TEXT NOT NULL DEFAULT '',
    saved_at TEXT NOT NULL,
    PRIMARY KEY (user_id, snapshot_id)
  )`;
};

/**
 * The index the favorites view reads through, newest first, ties by id.
 */
const snapshotFavoritesIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX snapshot_favorites_newest ON snapshot_favorites (user_id, saved_at DESC, snapshot_id DESC)`;
};

/**
 * The choices to reject a snapshot: one row per user and snapshot id with whether it is rejected (`rejected`, 1 or 0)
 * and the time of the press that chose it (`chosen_at`), so the later press wins in whatever order the saves arrive.
 */
const snapshotRejectionsTable = (sql: SqlClient) => {
  return sql`CREATE TABLE snapshot_rejections (
    user_id TEXT NOT NULL,
    snapshot_id TEXT NOT NULL,
    rejected INTEGER NOT NULL CHECK (rejected IN (0, 1)),
    chosen_at TEXT NOT NULL,
    PRIMARY KEY (user_id, snapshot_id)
  )`;
};

/**
 * The search defaults: one row per user with the filters as JSON.
 */
const snapshotPreferencesTable = (sql: SqlClient) => {
  return sql`CREATE TABLE snapshot_preferences (
    user_id TEXT NOT NULL PRIMARY KEY,
    filters TEXT NOT NULL,
    saved_at TEXT NOT NULL
  )`;
};

/**
 * Snapshot choices: the Snapshot Finder's favorites with their rating and notes, rejections and search defaults.
 */
export const snapshotChoicesMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [snapshotFavoritesTable(sqlClient), snapshotFavoritesIndex(sqlClient), snapshotRejectionsTable(sqlClient), snapshotPreferencesTable(sqlClient)];
});
