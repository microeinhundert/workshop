import { Array, Effect, Option, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import { generationListingCursor, ListingPositionSchema, requireListingPosition } from '#src/features/generations/api/generation-listing-cursor.ts';
import { type GenerationRecord, GenerationRecordSchema, isListedRecord, isSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import type { GenerationRepository } from '#src/features/generations/model/generation-repository.ts';
import { type SaveOutcome, SaveOutcomeSchema, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type GenerationRef, GenerationRefSchema, requireIdentifier } from '#src/shared/model/identifiers.ts';
import type { Page } from '#src/shared/model/operation.ts';

/**
 * Records listed per page, matching the gallery and history page size.
 */
const PAGE_LIMIT = 50;

/**
 * A generation or group record encoded as the JSON text of its row.
 */
const RecordBodySchema = Schema.fromJsonString(GenerationRecordSchema);

/**
 * A record row decoded into its record, with the keys a listing continues after.
 */
const RecordRowSchema = Schema.Struct({
  body: RecordBodySchema,
  draftId: Schema.String,
  requestId: Schema.String,
});

/**
 * Encodes a record as the JSON text of its row.
 */
const encodeBody = Schema.encodeEffect(RecordBodySchema);

/**
 * The row of a record: its keys, the columns listings filter by, all derived from the record, and its encoded body.
 */
const recordRow = Effect.fnUntraced(function* (userId: string, generation: GenerationRecord) {
  return {
    body: yield* encodeBody(generation),
    draftId: generation.draftId,
    isListed: isListedRecord(generation),
    kind: isSingleGeneration(generation) ? 'generation' : 'group',
    requestId: generation.requestId,
    status: generation.status,
    userId,
  };
});

/**
 * One page of decoded rows: at most a page of records, and the cursor after the last one when more rows follow.
 */
const pageOf = (rows: readonly (typeof RecordRowSchema.Type)[]): Page<GenerationRecord> => {
  const items = Array.take(rows, PAGE_LIMIT);

  return {
    items: Array.map(items, (row) => {
      return row.body;
    }),
    nextCursor: Option.filter(Option.map(Array.last(items), generationListingCursor), () => {
      return rows.length > PAGE_LIMIT;
    }),
  };
};

/**
 * Stores generation and group records in the `generations` table, scoped to one user. A request id names either a
 * generation or a group, never both, since both share the table's key.
 */
export class SqlGenerations implements GenerationRepository {
  /**
   * Reads up to a page and one more of the listed rows across all drafts in key order, after the position.
   */
  readonly allRows = findAll({
    execute: (after: typeof ListingPositionSchema.Encoded) => {
      return this.sql`SELECT body, draft_id, request_id FROM generations WHERE user_id = ${this.userId} AND is_listed = 1 AND (draft_id, request_id) > (${after.draftId}, ${after.requestId}) ORDER BY draft_id, request_id LIMIT ${PAGE_LIMIT + 1}`;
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
      return this.sql`SELECT body, draft_id, request_id FROM generations WHERE user_id = ${this.userId} AND is_listed = 1 AND draft_id = ${after.draftId} AND request_id > ${after.requestId} ORDER BY request_id LIMIT ${PAGE_LIMIT + 1}`;
    },
    Request: ListingPositionSchema,
    Result: RecordRowSchema,
  });

  /**
   * Reads the row of one record, or none.
   */
  readonly findRow = findOneOption({
    execute: (ref: typeof GenerationRefSchema.Encoded) => {
      return this.sql`SELECT body, draft_id, request_id FROM generations WHERE user_id = ${this.userId} AND draft_id = ${ref.draftId} AND request_id = ${ref.requestId}`;
    },
    Request: GenerationRefSchema,
    Result: RecordRowSchema,
  });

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

      return pageOf(rows);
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

      return pageOf(rows);
    },
  );

  /**
   * Writes a record, replacing the stored one unless that is a deletion tombstone the record is not: such a save is
   * refused and reports the tombstone, so a late poll can never resurrect a deleted generation.
   */
  readonly save = Effect.fn('SqlGenerations.save')(
    {
      self: this,
    },
    function* (generation: GenerationRecord) {
      const row = yield* recordRow(this.userId, generation);

      const written = yield* this.sql`INSERT INTO generations ${this.sql.insert(row)}
        ON CONFLICT (user_id, draft_id, request_id) DO UPDATE SET kind = excluded.kind, status = excluded.status, is_listed = excluded.is_listed, body = excluded.body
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
   * Stores the given user's records through the given SQL client.
   */
  constructor(sql: SqlClient, userId: string) {
    this.sql = sql;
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
}
