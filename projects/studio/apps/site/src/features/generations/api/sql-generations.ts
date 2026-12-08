import { Array, DateTime, Effect, Option, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';
import type { Fragment } from 'effect/sql/Statement';

import { generationRowKey } from '#src/features/generations/api/generation-row-key.ts';
import { recordBody, recordRow, RecordRowSchema } from '#src/features/generations/api/generation-rows.ts';
import { libraryRowsRequest, LibraryRowsRequestSchema, listingAfter, ListingAfterSchema, ListingRowSchema, pageOf, ROWS_PER_PAGE, rowsAfter, rowsMatching, rowsOrder } from '#src/features/generations/api/listing-rows.ts';
import { type GenerationRecord, standingRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import { SAVE_OUTCOME, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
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
   * Inserts a new record only when none exists under its key, returning whether this caller won the claim.
   */
  readonly claim = Effect.fn('SqlGenerations.claim')(
    {
      self: this,
    },
    function* (generation: GenerationRecord) {
      const row = yield* recordRow(this.userId, generation);
      // studio-allow-unscoped-sql: `recordRow` builds the row with the signed-in user id.
      const inserted = yield* this.sql`INSERT INTO generations ${this.sql.insert(row)} ON CONFLICT DO NOTHING RETURNING request_id`;

      return Array.isReadonlyArrayNonEmpty(inserted);
    },
    Effect.mapError(failure),
  );

  /**
   * Reads up to a page and one more of the cards of one draft's listed rows, newest first, after the position.
   */
  readonly draftRows = findAll({
    execute: ({ after, draftId }: typeof DraftAfterSchema.Encoded) => {
      return this.sql`SELECT kind, ${recordBody(this.sql)} AS body, draft_id, request_id, created AS time FROM generations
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
      const rows = yield* this.sql`SELECT 1 FROM generations WHERE user_id = ${this.userId} AND draft_id = ${draftId} AND status <> 'Deleted' LIMIT 1`;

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
      return this.newestRows([this.sql`kind = 'generation'`, this.sql`status <> 'Deleted'`, ...rowsMatching(this.sql, search)], after);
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
   * The outcome of a save the stored record refused, carrying that record: the tombstone of a deleted generation, or
   * the finished generation a save of an unfinished one left as it was.
   */
  readonly refusal = Effect.fn('SqlGenerations.refusal')(
    {
      self: this,
    },
    function* (ref: GenerationRef) {
      const stored = yield* this.get(ref);
      const record = yield* Effect.fromOption(stored);

      if (record.status !== 'Deleted') {
        return SAVE_OUTCOME.Kept({
          stored: record,
        });
      }

      return SAVE_OUTCOME.Deleted({
        tombstone: record,
      });
    },
    Effect.mapError(failure),
  );

  /**
   * Inserts the record or replaces the stored one where the condition holds, reporting whether a row was written.
   */
  readonly upsert = Effect.fn('SqlGenerations.upsert')(
    {
      self: this,
    },
    function* (generation: GenerationRecord, condition: Fragment) {
      const row = yield* recordRow(this.userId, generation);

      const written = yield* this.sql`INSERT INTO generations ${this.sql.insert(row)}
        ON CONFLICT (user_id, draft_id, request_id) DO UPDATE SET kind = excluded.kind, status = excluded.status, body = excluded.body,
          is_listed = CASE WHEN generations.group_id IS NULL THEN excluded.is_listed ELSE 0 END,
          favorited_at = CASE WHEN excluded.status = 'Deleted' THEN NULL ELSE generations.favorited_at END
        WHERE ${condition}
        RETURNING request_id`;

      return Array.isReadonlyArrayNonEmpty(written);
    },
  );

  /**
   * Writes a record, replacing the stored one unless that is a deletion tombstone the record is not: such a save is
   * refused and reports the tombstone, so a late poll can never resurrect a deleted generation. A save keeps the
   * stored favorite, except that a tombstone clears it in the same statement, and keeps the stored group, whose member
   * stays out of listings.
   */
  readonly save = Effect.fn('SqlGenerations.save')(
    {
      self: this,
    },
    function* (generation: GenerationRecord) {
      const written = yield* this.upsert(generation, this.sql`generations.status <> 'Deleted' OR excluded.status = 'Deleted'`);

      if (written) {
        return WRITTEN;
      }

      return yield* this.refusal(generation.ref);
    },
    Effect.mapError(failure),
  );

  /**
   * Writes a record like `save`, but only over a stored record that is still unfinished: one that is `Ready` is kept
   * and reported, as a deletion tombstone is, so a late outcome cannot replace a result that was stored meanwhile.
   */
  readonly saveUnfinished = Effect.fn('SqlGenerations.saveUnfinished')(
    {
      self: this,
    },
    function* (generation: GenerationRecord) {
      const written = yield* this.upsert(generation, this.sql`generations.status NOT IN ('Deleted', 'Ready')`);

      if (written) {
        return WRITTEN;
      }

      return yield* this.refusal(generation.ref);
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
   * The statement that reads up to a page and one more of the cards of the user's rows the selection names, across
   * all drafts, newest first and ties by key, after the position.
   */
  newestRows(selection: readonly Fragment[], after: typeof ListingAfterSchema.Encoded) {
    return this.sql`SELECT kind, ${recordBody(this.sql)} AS body, draft_id, request_id, created AS time FROM generations
      WHERE ${this.sql.and([this.sql`user_id = ${this.userId}`, ...selection, ...rowsAfter(this.sql, 'created', after)])}
      ${rowsOrder(this.sql, 'created', after)} LIMIT ${ROWS_PER_PAGE}`;
  }
}
