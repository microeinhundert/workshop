import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The index the image listing reads every live individual generation through, group members included, newest first,
 * ties by key.
 */
const generationsImagesIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_images ON generations (user_id, created, draft_id, request_id) WHERE kind = 'generation' AND status <> 'Deleted'`;
};

/**
 * The index the group listing reads the listed groups through, newest first, ties by key.
 */
const generationsGroupsIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_groups ON generations (user_id, is_listed, created, draft_id, request_id) WHERE kind = 'group'`;
};

/**
 * Image and group listings: the partial indexes the listing of every image and the listing of every group page
 * through newest first.
 */
export const imageAndGroupListingsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [generationsImagesIndex(sqlClient), generationsGroupsIndex(sqlClient)];
});
