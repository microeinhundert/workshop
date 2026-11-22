import { Array, type DateTime, Effect, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import { favoriteListingCursor, FavoritePositionSchema, requireFavoritePosition } from '#src/features/generations/api/favorite-listing-cursor.ts';
import { PAGE_LIMIT, pageOf, recordBody, RecordRowSchema } from '#src/features/generations/api/generation-rows.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * A favorite's row decoded into its record, with the favorite time and keys the favorites listing continues after.
 */
const FavoriteRowSchema = Schema.Struct({
  ...RecordRowSchema.fields,
  favoritedAt: Schema.DateTimeUtcFromString,
});

/**
 * Where the favorites listing continues: after a favorite, or from the newest favorite.
 */
const FavoritesAfterSchema = Schema.Option(FavoritePositionSchema);

/**
 * A generation to mark a favorite, and the favorite time it gets unless it already is one.
 */
const FavoriteMarkSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  favoritedAt: Schema.DateTimeUtcFromString,
});

/**
 * The favorite time a marked generation keeps, read back from its column.
 */
const FavoritedAtRowSchema = FavoriteMarkSchema.mapFields(Struct.pick(['favoritedAt']));

/**
 * Keeps the favorite times of one user's generations in the `favorited_at` column of the `generations` table, its one
 * stored place: marks and unmarks live individual generations and lists the favorites, newest favorite first. Each
 * mark is one statement whose condition refuses deleted, unknown and group records.
 */
export class SqlGenerationFavorites {
  /**
   * Marks a live individual generation a favorite unless it already is one, reading back the favorite time it keeps.
   */
  readonly markFavorite = findOneOption({
    execute: (mark: typeof FavoriteMarkSchema.Encoded) => {
      return this.sql`UPDATE generations SET favorited_at = COALESCE(favorited_at, ${mark.favoritedAt})
        WHERE ${this.liveGeneration(mark)}
        RETURNING favorited_at`;
    },
    Request: FavoriteMarkSchema,
    Result: FavoritedAtRowSchema,
  });

  /**
   * Marks a live individual generation a favorite; one that already is keeps its first favorite time. Answers the
   * favorite time, or none for a deleted, unknown or group record.
   */
  readonly favorite = Effect.fn('SqlGenerationFavorites.favorite')(
    {
      self: this,
    },
    function* (ref: GenerationRef, now: DateTime.Utc) {
      const marked = yield* this.markFavorite({
        ...ref,
        favoritedAt: now,
      });

      return Option.map(marked, Struct.get('favoritedAt'));
    },
    Effect.mapError(failure),
  );

  /**
   * Reads up to a page and one more of the favorites, newest favorite first and ties by key, after the position.
   */
  readonly favoriteRows = findAll({
    execute: (after: typeof FavoritesAfterSchema.Encoded) => {
      return this.sql`SELECT ${recordBody(this.sql)} AS body, draft_id, request_id, favorited_at FROM generations
        WHERE ${this.sql.and([this.sql`user_id = ${this.userId}`, this.sql`favorited_at IS NOT NULL`, ...this.favoritesAfter(after)])}
        ORDER BY favorited_at DESC, draft_id DESC, request_id DESC LIMIT ${PAGE_LIMIT + 1}`;
    },
    Request: FavoritesAfterSchema,
    Result: FavoriteRowSchema,
  });

  /**
   * Lists the favorites, newest favorite first.
   */
  readonly list = Effect.fn('SqlGenerationFavorites.list')(
    {
      self: this,
    },
    function* (cursor?: string) {
      const after = yield* domain(() => {
        return requireFavoritePosition(cursor);
      });

      const rows = yield* this.favoriteRows(after).pipe(Effect.mapError(failure));

      return pageOf(rows, favoriteListingCursor);
    },
  );

  readonly sql: SqlClient;

  /**
   * Unmarks a favorite, answering whether the record is a live individual generation.
   */
  readonly unfavorite = Effect.fn('SqlGenerationFavorites.unfavorite')(
    {
      self: this,
    },
    function* (ref: GenerationRef) {
      const unmarked = yield* this.sql`UPDATE generations SET favorited_at = NULL WHERE ${this.liveGeneration(ref)} RETURNING request_id`;

      return Array.isReadonlyArrayNonEmpty(unmarked);
    },
    Effect.mapError(failure),
  );

  readonly userId: string;

  /**
   * Keeps the given user's favorites through the given SQL client.
   */
  constructor(sql: SqlClient, userId: string) {
    this.sql = sql;
    this.userId = userId;
  }

  /**
   * The condition that continues the favorites listing after its position: none at the newest favorite.
   */
  favoritesAfter(after: typeof FavoritesAfterSchema.Encoded) {
    return Option.toArray(
      Option.map(after, (position) => {
        return this.sql`(favorited_at, draft_id, request_id) < (${position.favoritedAt}, ${position.draftId}, ${position.requestId})`;
      }),
    );
  }

  /**
   * The condition that selects the user's live individual generation under a key: never a tombstone or a group.
   */
  liveGeneration(ref: typeof GenerationRefSchema.Encoded) {
    return this.sql`user_id = ${this.userId} AND draft_id = ${ref.draftId} AND request_id = ${ref.requestId} AND kind = 'generation' AND status <> 'Deleted'`;
  }
}
