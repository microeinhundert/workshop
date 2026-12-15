import { Array, type DateTime, Effect, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import { generationRowKey } from '#src/features/generations/api/generation-row-key.ts';
import { listedBody } from '#src/features/generations/api/generation-rows.ts';
import { libraryRowsRequest, LibraryRowsRequestSchema, ListingRowSchema, pageOf, ROWS_PER_PAGE, rowsAfter, rowsMatching, rowsOrder } from '#src/features/generations/api/listing-rows.ts';
import type { FavoriteRepository } from '#src/features/generations/model/favorite-repository.ts';
import { liveGenerationRows } from '#src/shared/api/database/live-generation-rows.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type GenerationRef, GenerationRefSchema, type UserId } from '#src/shared/model/identifiers.ts';
import type { LibraryStart } from '#src/shared/model/library-query.ts';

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
export class SqlGenerationFavorites implements FavoriteRepository {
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
   * Reads up to a page and one more of the favorites' cards, newest favorite first and ties by key, after the
   * position, whose prompt holds the searched words, if any.
   */
  readonly favoriteRows = findAll({
    execute: ({ after, search }: typeof LibraryRowsRequestSchema.Encoded) => {
      return this.sql`SELECT kind, ${listedBody(this.sql)} AS body, draft_id, request_id, favorited_at AS time FROM generations
        WHERE ${this.sql.and([this.sql`user_id = ${this.userId}`, this.sql`favorited_at IS NOT NULL`, ...rowsMatching(this.sql, search), ...rowsAfter(this.sql, 'favorited_at', after)])}
        ${rowsOrder(this.sql, 'favorited_at', after)} LIMIT ${ROWS_PER_PAGE}`;
    },
    Request: LibraryRowsRequestSchema,
    Result: ListingRowSchema,
  });

  /**
   * Lists the favorites' cards from where the page starts, newest favorite first, whose prompt holds the searched
   * words, if the start names any.
   */
  readonly list = Effect.fn('SqlGenerationFavorites.list')(
    {
      self: this,
    },
    function* (start: LibraryStart) {
      const request = yield* libraryRowsRequest(start);
      const rows = yield* this.favoriteRows(request);

      return yield* pageOf(rows, request.after);
    },
    Effect.mapError(failure),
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

  readonly userId: UserId;

  /**
   * Keeps the favorites of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.sql = database.sql;
    this.userId = userId;
  }

  /**
   * The condition that selects the user's live individual generation under a key: never a tombstone or a group.
   */
  liveGeneration(ref: typeof GenerationRefSchema.Encoded) {
    return this.sql`${generationRowKey(this, ref)} AND kind = 'generation' AND ${liveGenerationRows(this.sql)}`;
  }
}
