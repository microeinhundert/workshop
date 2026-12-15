import { Array, DateTime, Effect, Option, Predicate, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';
import type { Fragment } from 'effect/sql/Statement';

import { generationRowKey } from '#src/features/generations/api/generation-row-key.ts';
import { listedBody, recordBody, recordRow, RecordRowSchema } from '#src/features/generations/api/generation-rows.ts';
import { libraryRowsRequest, LibraryRowsRequestSchema, listingAfter, ListingAfterSchema, ListingRowSchema, pageOf, ROWS_PER_PAGE, rowsAfter, rowsMatching, rowsOrder } from '#src/features/generations/api/listing-rows.ts';
import { type GenerationRecord, standingRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import { predecessorsOf } from '#src/features/generations/model/generation-transitions.ts';
import { MAX_GROUP_MEMBERS } from '#src/features/generations/model/group-request.ts';
import { MISSING, SAVE_OUTCOME, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { liveGenerationRows } from '#src/shared/api/database/live-generation-rows.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type DraftId, DraftIdSchema, type GenerationRef, GenerationRefSchema, type UserId } from '#src/shared/model/identifiers.ts';
import type { LibraryStart } from '#src/shared/model/library-query.ts';
import type { ListingStart } from '#src/shared/model/listing-start.ts';

/**
 * Where one draft's history continues: the draft, and the position after which its next page starts.
 */
const DraftAfterSchema = Schema.Struct({
  after: ListingAfterSchema,
  draftId: DraftIdSchema,
});

/**
 * Stores generation and group records in the `generations` table, scoped to one user, and lists them newest first:
 * the listed cards, every live individual generation and every listed group. A request id names either a generation
 * or a group, never both, since both share the table's key. Every read answers its records and cards as they stand at
 * the time of the read (`standingStatus`), so a submission that lost its outcome reads as uncertain without a write.
 * Favorites and group memberships live in their own columns, which `SqlGenerationFavorites` and `SqlGenerationGroups`
 * keep.
 */
export class SqlGenerations implements GenerationRepository {
  /**
   * Reads up to a page and one more of the cards of the listed rows across all drafts, newest first, after the
   * position.
   */
  readonly allRows = findAll({
    execute: (after: typeof ListingAfterSchema.Encoded) => {
      return this.newestRows([this.sql`is_listed = 1`], after);
    },
    Request: ListingAfterSchema,
    Result: ListingRowSchema,
  });

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Inserts a new record only when none exists under its key, returning whether this caller won the claim. A member
   * is also claimed only while its group keeps fewer than {@link MAX_GROUP_MEMBERS} members that were not deleted: the
   * count and the insert are one statement, so concurrent claims never pass the cap.
   */
  readonly claim = Effect.fn('SqlGenerations.claim')(
    {
      self: this,
    },
    function* (generation: GenerationRecord) {
      const row = yield* recordRow(this.userId, generation);

      if (Predicate.isUndefined(row.groupId)) {
        // studio-allow-unscoped-sql: `recordRow` builds the row with the signed-in user id.
        const inserted = yield* this.sql`INSERT INTO generations ${this.sql.insert(row)} ON CONFLICT DO NOTHING RETURNING request_id`;

        return Array.isReadonlyArrayNonEmpty(inserted);
      }

      const inserted = yield* this.sql`INSERT INTO generations (user_id, draft_id, request_id, kind, status, is_listed, created, group_id, body)
        SELECT ${row.userId}, ${row.draftId}, ${row.requestId}, ${row.kind}, ${row.status}, ${row.isListed}, ${row.created}, ${row.groupId}, ${row.body}
        WHERE (SELECT COUNT(*) FROM generations WHERE user_id = ${row.userId} AND draft_id = ${row.draftId} AND group_id = ${row.groupId} AND ${liveGenerationRows(this.sql)}) < ${MAX_GROUP_MEMBERS}
        ON CONFLICT DO NOTHING RETURNING request_id`;

      return Array.isReadonlyArrayNonEmpty(inserted);
    },
    Effect.mapError(failure),
  );

  /**
   * Reads up to a page and one more of the cards of one draft's listed rows, newest first, after the position.
   */
  readonly draftRows = findAll({
    execute: ({ after, draftId }: typeof DraftAfterSchema.Encoded) => {
      return this.sql`SELECT kind, ${listedBody(this.sql)} AS body, draft_id, request_id, created AS time FROM generations
        WHERE ${this.sql.and([this.sql`user_id = ${this.userId}`, this.sql`draft_id = ${draftId}`, this.sql`is_listed = 1`, ...rowsAfter(this.sql, 'created', after)])}
        ${rowsOrder(this.sql, 'created', after)} LIMIT ${ROWS_PER_PAGE}`;
    },
    Request: DraftAfterSchema,
    Result: ListingRowSchema,
  });

  /**
   * Reads the row of one record, or none.
   */
  readonly findRow = findOneOption({
    execute: (ref: typeof GenerationRefSchema.Encoded) => {
      return this.sql`SELECT ${recordBody(this.sql)} AS body FROM generations WHERE ${generationRowKey(this, ref)}`;
    },
    Request: GenerationRefSchema,
    Result: RecordRowSchema,
  });

  /**
   * Reads one record as it stands now (`standingRecord`), or none when it does not exist.
   */
  readonly get = Effect.fn('SqlGenerations.get')(
    {
      self: this,
    },
    function* (ref: GenerationRef) {
      const row = yield* this.findRow(ref);
      const now = yield* DateTime.now;

      return Option.map(row, ({ body }) => {
        return standingRecord(body, now);
      });
    },
    Effect.mapError(failure),
  );

  /**
   * Reads up to a page and one more of the cards of the listed groups, newest first, after the position.
   */
  readonly groupRows = findAll({
    execute: (after: typeof ListingAfterSchema.Encoded) => {
      return this.newestRows([this.sql`kind = 'group'`, this.sql`is_listed = 1`], after);
    },
    Request: ListingAfterSchema,
    Result: ListingRowSchema,
  });

  /**
   * Whether the draft has a generation or group record that was not deleted.
   */
  readonly hasLive = Effect.fn('SqlGenerations.hasLive')(
    {
      self: this,
    },
    function* (draftId: DraftId) {
      const rows = yield* this.sql`SELECT 1 FROM generations WHERE user_id = ${this.userId} AND draft_id = ${draftId} AND ${liveGenerationRows(this.sql)} LIMIT 1`;

      return Array.isReadonlyArrayNonEmpty(rows);
    },
    Effect.mapError(failure),
  );

  /**
   * Reads up to a page and one more of the cards of the live individual generations, group members included, newest
   * first, after the position, whose prompt holds the searched words, if any.
   */
  readonly imageRows = findAll({
    execute: ({ after, search }: typeof LibraryRowsRequestSchema.Encoded) => {
      return this.newestRows([this.sql`kind = 'generation'`, liveGenerationRows(this.sql), ...rowsMatching(this.sql, search)], after);
    },
    Request: LibraryRowsRequestSchema,
    Result: ListingRowSchema,
  });

  /**
   * Lists the cards of one draft's listed records from where the page starts, newest first.
   */
  readonly list = Effect.fn('SqlGenerations.list')(
    {
      self: this,
    },
    function* (draftId: DraftId, start: ListingStart) {
      const after = yield* listingAfter(start);

      const rows = yield* this.draftRows({
        after,
        draftId,
      });

      return yield* pageOf(rows, after);
    },
    Effect.mapError(failure),
  );

  /**
   * Lists the cards of the listed records across all drafts from where the page starts, newest first.
   */
  readonly listAll = Effect.fn('SqlGenerations.listAll')(
    {
      self: this,
    },
    function* (start: ListingStart) {
      const after = yield* listingAfter(start);
      const rows = yield* this.allRows(after);

      return yield* pageOf(rows, after);
    },
    Effect.mapError(failure),
  );

  /**
   * Lists the cards of the listed groups across all drafts from where the page starts, newest first.
   */
  readonly listGroups = Effect.fn('SqlGenerations.listGroups')(
    {
      self: this,
    },
    function* (start: ListingStart) {
      const after = yield* listingAfter(start);
      const rows = yield* this.groupRows(after);

      return yield* pageOf(rows, after);
    },
    Effect.mapError(failure),
  );

  /**
   * Lists the cards of every live individual generation across all drafts, group members included, from where
   * the page starts, newest first, whose prompt holds the searched words, if the start names any.
   */
  readonly listImages = Effect.fn('SqlGenerations.listImages')(
    {
      self: this,
    },
    function* (start: LibraryStart) {
      const request = yield* libraryRowsRequest(start);
      const rows = yield* this.imageRows(request);

      return yield* pageOf(rows, request.after);
    },
    Effect.mapError(failure),
  );

  /**
   * The outcome of a save that wrote no row, read from the record as it is stored: none exists under the key, it is a
   * deletion tombstone, or it is a record the saved one may not follow, which is kept.
   */
  readonly refusal = Effect.fn('SqlGenerations.refusal')(
    {
      self: this,
    },
    function* (ref: GenerationRef) {
      const stored = yield* this.get(ref);

      if (Option.isNone(stored)) {
        return MISSING;
      }

      if (stored.value.isDeleted) {
        return SAVE_OUTCOME.Deleted({
          tombstone: stored.value,
        });
      }

      return SAVE_OUTCOME.Kept({
        stored: stored.value,
      });
    },
  );

  /**
   * Replaces the stored record of the same kind whose status the saved one may follow (`predecessorsOf`), in one
   * statement that reports whether it wrote: a save creates no record, so one erased meanwhile stays gone, and a late
   * poll, download or outcome never replaces a deleted, finished or failed generation. A refused save reports the
   * record that stands instead (`refusal`). A save keeps the stored favorite, except that a tombstone clears it in the
   * same statement, and keeps the stored group, whose member stays out of listings.
   */
  readonly save = Effect.fn('SqlGenerations.save')(
    {
      self: this,
    },
    function* (record: GenerationRecord) {
      const row = yield* recordRow(this.userId, record);

      const written = yield* this.sql`UPDATE generations SET status = ${row.status}, body = ${row.body},
          is_listed = CASE WHEN group_id IS NULL THEN ${row.isListed} ELSE 0 END, favorited_at = ${this.favoriteKept(record)}
        WHERE ${generationRowKey(this, row)} AND kind = ${row.kind} AND ${this.sql.in('status', predecessorsOf(record))}
        RETURNING request_id`;

      if (Array.isReadonlyArrayNonEmpty(written)) {
        return WRITTEN;
      }

      return yield* this.refusal(record.ref);
    },
    Effect.mapError(failure),
  );

  /**
   * Stores the records of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.sql = database.sql;
    this.userId = userId;
  }

  /**
   * The favorite time a saved record's row keeps: the stored one, or none for a tombstone.
   */
  favoriteKept(record: GenerationRecord) {
    if (record.isDeleted) {
      return this.sql`NULL`;
    }

    return this.sql`favorited_at`;
  }

  /**
   * The statement that reads up to a page and one more of the cards of the user's rows the selection names, across
   * all drafts, newest first and ties by key, after the position.
   */
  newestRows(selection: readonly Fragment[], after: typeof ListingAfterSchema.Encoded) {
    return this.sql`SELECT kind, ${listedBody(this.sql)} AS body, draft_id, request_id, created AS time FROM generations
      WHERE ${this.sql.and([this.sql`user_id = ${this.userId}`, ...selection, ...rowsAfter(this.sql, 'created', after)])}
      ${rowsOrder(this.sql, 'created', after)} LIMIT ${ROWS_PER_PAGE}`;
  }
}
