import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * Drops the index that read listed generations in key order, which no listing uses.
 */
const dropGenerationsListedIndex = (sql: SqlClient) => {
  return sql`DROP INDEX generations_listed`;
};

/**
 * The index the generation listing reads listed generations through, newest first, ties by key.
 */
const generationsNewestIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_newest ON generations (user_id, is_listed, created, draft_id, request_id)`;
};

/**
 * The index a draft's history reads its listed generations through, newest first, ties by request id.
 */
const generationsDraftNewestIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_draft_newest ON generations (user_id, draft_id, is_listed, created, request_id)`;
};

/**
 * Newest-first listings: replaces the key-ordered listing index with the indexes the generation listing and a draft's
 * history page through by creation time.
 */
export const newestFirstListingsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [dropGenerationsListedIndex(sqlClient), generationsNewestIndex(sqlClient), generationsDraftNewestIndex(sqlClient)];
});
