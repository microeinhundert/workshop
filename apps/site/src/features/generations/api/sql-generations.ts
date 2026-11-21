import { Array, type DateTime, Effect, Option } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import { generationListingCursor, ListingPositionSchema, requireListingPosition } from '#src/features/generations/api/generation-listing-cursor.ts';
import { PAGE_LIMIT, pageOf, recordBody, recordRow, RecordRowSchema } from '#src/features/generations/api/generation-rows.ts';
import { SqlGenerationFavorites } from '#src/features/generations/api/sql-generation-favorites.ts';
import { SqlGenerationGroups } from '#src/features/generations/api/sql-generation-groups.ts';
import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import { type SaveOutcome, SaveOutcomeSchema, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type GenerationRef, GenerationRefSchema, requireIdentifier } from '#src/shared/model/identifiers.ts';

/**
 * Stores generation and group records in the `generations` table, scoped to one user. A request id names either a
 * generation or a group, never both, since both share the table's key. Favorites and group memberships live in
 * their own columns, which `SqlGenerationFavorites` and `SqlGenerationGroups` keep.
 */
export class SqlGenerations implements GenerationRepository {
  /**
   * Reads up to a page and one more of the listed rows across all drafts in key order, after the position.
   */
  readonly allRows = findAll({
    execute: (after: typeof ListingPositionSchema.Encoded) => {
      return this.sql`SELECT ${recordBody(this.sql)} AS body, draft_id, request_id FROM generations WHERE user_id = ${this.userId} AND is_listed = 1 AND (draft_id, request_id) > (${after.draftId}, ${after.requestId}) ORDER BY draft_id, request_id LIMIT ${PAGE_LIMIT + 1}`;
    },
    Request: ListingPositionSchema,
    Result: RecordRowSchema,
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
   * Reads up to a page and one more of one draft's listed rows in key order, after the position's request id.
   */
  readonly draftRows = findAll({
    execute: (after: typeof ListingPositionSchema.Encoded) => {
      return this.sql`SELECT ${recordBody(this.sql)} AS body, draft_id, request_id FROM generations WHERE user_id = ${this.userId} AND is_listed = 1 AND draft_id = ${after.draftId} AND request_id > ${after.requestId} ORDER BY request_id LIMIT ${PAGE_LIMIT + 1}`;
    },
    Request: ListingPositionSchema,
    Result: RecordRowSchema,
  });

  /**
   * The favorite marks and listing of the same user's generations.
   */
  readonly favorites: SqlGenerationFavorites;

  /**
   * Reads the row of one record, or none.
   */
  readonly findRow = findOneOption({
    execute: (ref: typeof GenerationRefSchema.Encoded) => {
      return this.sql`SELECT ${recordBody(this.sql)} AS body, draft_id, request_id FROM generations WHERE user_id = ${this.userId} AND draft_id = ${ref.draftId} AND request_id = ${ref.requestId}`;
    },
    Request: GenerationRefSchema,
    Result: RecordRowSchema,
  });

  /**
   * The group memberships of the same user's generations.
   */
  readonly groups: SqlGenerationGroups;

  /**
   * Lists one draft's listed records.
   */
  readonly list = Effect.fn('SqlGenerations.list')(
    {
      self: this,
    },
    function* (draft: string, cursor?: string) {
      const draftId = yield* domain(() => {
        return requireIdentifier(draft);
      });

      const after = yield* this.cursorAfter(cursor);

      const rows = yield* this.draftRows({
        draftId,
        requestId: after.requestId,
      }).pipe(Effect.mapError(failure));

      return pageOf(rows, generationListingCursor);
    },
  );

  /**
   * Lists listed records across all drafts.
   */
  readonly listAll = Effect.fn('SqlGenerations.listAll')(
    {
      self: this,
    },
    function* (cursor?: string) {
      const after = yield* this.cursorAfter(cursor);

      const rows = yield* this.allRows(after).pipe(Effect.mapError(failure));

      return pageOf(rows, generationListingCursor);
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
   * Stores the given user's records in the given database.
   */
  constructor(database: RecordDatabase, userId: string) {
    this.favorites = new SqlGenerationFavorites(database.sql, userId);
    this.groups = new SqlGenerationGroups(database, userId);
    this.sql = database.sql;
    this.userId = userId;
  }

  /**
   * The position a listing continues after: the decoded cursor, or the start.
   */
  cursorAfter(cursor: string | undefined) {
    return domain(() => {
      return requireListingPosition(cursor);
    });
  }

  /**
   * Marks a live individual generation a favorite, answering its favorite time.
   */
  favorite(ref: GenerationRef, now: DateTime.Utc) {
    return this.favorites.favorite(ref, now);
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
   * Lists the favorites, newest favorite first.
   */
  listFavorites(cursor?: string) {
    return this.favorites.list(cursor);
  }

  /**
   * Lists a group's members, tombstones included, in the order they were created.
   */
  members(group: GenerationRef) {
    return this.groups.members(group);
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
          return SaveOutcomeSchema.cases.Deleted.make({
            tombstone,
          });
        },
      }),
    );
  }

  /**
   * Moves a live generation that belongs to no group into the new group, storing the group in the same atomic write,
   * and answers the group it belongs to afterwards.
   */
  startGroup(original: GenerationRef, group: GenerationGroup) {
    return this.groups.start(original, group);
  }

  /**
   * Unmarks a favorite, answering whether the record is a live individual generation.
   */
  unfavorite(ref: GenerationRef) {
    return this.favorites.unfavorite(ref);
  }
}
