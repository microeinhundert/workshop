import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The favorite time of a generation: when its owner marked it a favorite, absent while it is none.
 */
const favoritedAtColumn = (sql: SqlClient) => {
  return sql`ALTER TABLE generations ADD COLUMN favorited_at TEXT`;
};

/**
 * The index the favorites listing reads the favorite generations through, newest favorite first, ties by key.
 */
const generationsFavoritesIndex = (sql: SqlClient) => {
  return sql`CREATE INDEX generations_favorites ON generations (user_id, favorited_at, draft_id, request_id) WHERE favorited_at IS NOT NULL`;
};

/**
 * Favorites: a nullable favorite time on every generation row and the index the favorites listing reads.
 */
export const favoritesMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [favoritedAtColumn(sqlClient), generationsFavoritesIndex(sqlClient)];
});
