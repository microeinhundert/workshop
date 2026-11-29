import { Array, Effect, Option, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';
import type { Fragment } from 'effect/sql/Statement';

import { generationRowKey } from '#src/features/generations/api/generation-row-key.ts';
import { recordBody, recordRow, RecordRowSchema } from '#src/features/generations/api/generation-rows.ts';
import { listingAfter, ListingAfterSchema, ListingRowSchema, pageOf, ROWS_PER_PAGE, rowsAfter } from '#src/features/generations/api/listing-rows.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import { SAVE_OUTCOME, type SaveOutcome, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type DraftId, DraftIdSchema, type GenerationRef, GenerationRefSchema, type UserId } from '#src/shared/model/identifiers.ts';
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
 * or a group, never both, since both share the table's key. Favorites and group memberships live in their
 * own columns, which `SqlGenerationFavorites` and `SqlGenerationGroups` keep.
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
        ORDER BY created DESC, draft_id DESC, request_id DESC LIMIT ${ROWS_PER_PAGE}`;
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
   * Reads up to a page and one more of the cards of the live individual generations, group members included, newest
   * first, after the position.
   */
  readonly imageRows = findAll({
    execute: (after: typeof ListingAfterSchema.Encoded) => {
      return this.newestRows([this.sql`kind = 'generation'`, this.sql`status <> 'Deleted'`], after);
    },
    Request: ListingAfterSchema,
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

      return yield* pageOf(rows);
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

      return yield* pageOf(rows);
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

      return yield* pageOf(rows);
    },
    Effect.mapError(failure),
  );

  /**
   * Lists the cards of every live individual generation across all drafts, group members included, from where
   * the page starts, newest first.
   */
  readonly listImages = Effect.fn('SqlGenerations.listImages')(
    {
      self: this,
    },
    function* (start: ListingStart) {
      const after = yield* listingAfter(start);
      const rows = yield* this.imageRows(after);

      return yield* pageOf(rows);
    },
    Effect.mapError(failure),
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
      const row = yield* recordRow(this.userId, generation);

      const written = yield* this.sql`INSERT INTO generations ${this.sql.insert(row)}
        ON CONFLICT (user_id, draft_id, request_id) DO UPDATE SET kind = excluded.kind, status = excluded.status, body = excluded.body,
          is_listed = CASE WHEN generations.group_id IS NULL THEN excluded.is_listed ELSE 0 END,
          favorited_at = CASE WHEN excluded.status = 'Deleted' THEN NULL ELSE generations.favorited_at END
        WHERE generations.status <> 'Deleted' OR excluded.status = 'Deleted'
        RETURNING request_id`;

      if (Array.isReadonlyArrayNonEmpty(written)) {
        return WRITTEN;
      }

      return yield* this.refusal(generation.ref);
    },
    Effect.mapError(failure),
  );

  /**
   * Replaces the record only while its row still says `Submitting`, so an outcome saved meanwhile is never lost.
   */
  readonly saveIfSubmitting = Effect.fn('SqlGenerations.saveIfSubmitting')(
    {
      self: this,
    },
    function* (generation: GenerationRecord) {
      const { body, status } = yield* recordRow(this.userId, generation);

      const written = yield* this.sql`UPDATE generations SET status = ${status}, body = ${body}
        WHERE ${generationRowKey(this, generation.ref)} AND status = 'Submitting' RETURNING request_id`;

      return Array.isReadonlyArrayNonEmpty(written);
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
   * Reads one record, or none when it does not exist.
   */
  get(ref: GenerationRef) {
    return this.findRow(ref).pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Option.map(Struct.get('body')),
      }),
    );
  }

  /**
   * The statement that reads up to a page and one more of the cards of the user's rows the selection names, across
   * all drafts, newest first and ties by key, after the position.
   */
  newestRows(selection: readonly Fragment[], after: typeof ListingAfterSchema.Encoded) {
    return this.sql`SELECT kind, ${recordBody(this.sql)} AS body, draft_id, request_id, created AS time FROM generations
      WHERE ${this.sql.and([this.sql`user_id = ${this.userId}`, ...selection, ...rowsAfter(this.sql, 'created', after)])}
      ORDER BY created DESC, draft_id DESC, request_id DESC LIMIT ${ROWS_PER_PAGE}`;
  }

  /**
   * The outcome of a save the stored tombstone refused, carrying that tombstone.
   */
  refusal(ref: GenerationRef) {
    const stored = this.get(ref);

    return Effect.gen(function* () {
      const found = yield* stored;

      return yield* Effect.fromOption(found);
    }).pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: (tombstone): SaveOutcome => {
          return SAVE_OUTCOME.Deleted({
            tombstone,
          });
        },
      }),
    );
  }
}
