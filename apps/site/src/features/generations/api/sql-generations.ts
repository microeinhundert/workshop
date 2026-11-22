import { Array, Effect, Option, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import { generationRowKey } from '#src/features/generations/api/generation-row-key.ts';
import { recordBody, recordRow, RecordRowSchema } from '#src/features/generations/api/generation-rows.ts';
import { requireListingPosition } from '#src/features/generations/api/listing-cursor.ts';
import { ListingAfterSchema, ListingRowSchema, pageOf, ROWS_PER_PAGE, rowsAfter } from '#src/features/generations/api/listing-rows.ts';
import type { GalleryPosition } from '#src/features/generations/model/gallery-views.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import { SAVE_OUTCOME, type SaveOutcome, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type GenerationRef, GenerationRefSchema, IdentifierSchema, requireIdentifier } from '#src/shared/model/identifiers.ts';

/**
 * Where one draft's history continues: the draft, and the position after which its next page starts.
 */
const DraftAfterSchema = Schema.Struct({
  after: ListingAfterSchema,
  draftId: IdentifierSchema,
});

/**
 * Stores generation and group records in the `generations` table, scoped to one user. A request id names either a
 * generation or a group, never both, since both share the table's key. Favorites and group memberships live in their
 * own columns, which `SqlGenerationFavorites` and `SqlGenerationGroups` keep.
 */
export class SqlGenerations implements GenerationRepository {
  /**
   * Reads up to a page and one more of the cards of the listed rows across all drafts, newest first, after the
   * position.
   */
  readonly allRows = findAll({
    execute: (after: typeof ListingAfterSchema.Encoded) => {
      return this.sql`SELECT kind, ${recordBody(this.sql)} AS body, draft_id, request_id, created AS time FROM generations
        WHERE ${this.sql.and([this.sql`user_id = ${this.userId}`, this.sql`is_listed = 1`, ...rowsAfter(this.sql, 'created', after)])}
        ORDER BY created DESC, draft_id DESC, request_id DESC LIMIT ${ROWS_PER_PAGE}`;
    },
    Request: ListingAfterSchema,
    Result: ListingRowSchema,
  });

  readonly sql: SqlClient;

  readonly userId: string;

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
   * Lists the cards of one draft's listed records from the position, newest first.
   */
  readonly list = Effect.fn('SqlGenerations.list')(
    {
      self: this,
    },
    function* (draft: string, position: GalleryPosition) {
      const draftId = yield* domain(() => {
        return requireIdentifier(draft);
      });

      const after = yield* this.positionAfter(position);

      const rows = yield* this.draftRows({
        after,
        draftId,
      });

      return yield* pageOf(rows);
    },
    Effect.mapError(failure),
  );

  /**
   * Lists the cards of the listed records across all drafts from the position, newest first.
   */
  readonly listAll = Effect.fn('SqlGenerations.listAll')(
    {
      self: this,
    },
    function* (position: GalleryPosition) {
      const after = yield* this.positionAfter(position);
      const rows = yield* this.allRows(after);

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
        onSuccess: Option.map((row) => {
          return row.body;
        }),
      }),
    );
  }

  /**
   * The stored position a listing continues after: the decoded cursor of the gallery position, or none at the start.
   */
  positionAfter(position: GalleryPosition) {
    return domain(() => {
      return requireListingPosition(position.cursor);
    });
  }

  /**
   * The outcome of a save the stored tombstone refused, carrying that tombstone.
   */
  refusal(ref: GenerationRef) {
    return this.get(ref).pipe(
      Effect.flatMap(Effect.fromOption),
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
