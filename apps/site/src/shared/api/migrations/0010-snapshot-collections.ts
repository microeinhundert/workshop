import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The collections: one row per user and collection id with its name and when it was made. The id is minted by the
 * browser, so creating a collection twice is one row.
 */
const snapshotCollectionsTable = (sql: SqlClient) => {
  return sql`CREATE TABLE snapshot_collections (
    user_id TEXT NOT NULL,
    collection_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, collection_id)
  )`;
};

/**
 * The index the collections page reads through, newest first, ties by id.
 */
const snapshotCollectionsIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX snapshot_collections_newest ON snapshot_collections (user_id, created_at DESC, collection_id DESC)`;
};

/**
 * The members of the collections: one row per user, collection and snapshot id with the finder's record of the
 * snapshot as JSON and when it was added. No bytes are stored, and a favorite's row is a separate one.
 */
const snapshotCollectionMembersTable = (sql: SqlClient) => {
  return sql`CREATE TABLE snapshot_collection_members (
    user_id TEXT NOT NULL,
    collection_id TEXT NOT NULL,
    snapshot_id TEXT NOT NULL,
    snapshot TEXT NOT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY (user_id, collection_id, snapshot_id)
  )`;
};

/**
 * The index the lightbox reads the collections of one snapshot through.
 */
const snapshotCollectionMembersBySnapshotIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX snapshot_collection_members_by_snapshot ON snapshot_collection_members (user_id, snapshot_id)`;
};

/**
 * Snapshot collections: the named collections a person keeps and the snapshots in them.
 */
export const snapshotCollectionsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [snapshotCollectionsTable(sqlClient), snapshotCollectionsIndex(sqlClient), snapshotCollectionMembersTable(sqlClient), snapshotCollectionMembersBySnapshotIndex(sqlClient)];
});
