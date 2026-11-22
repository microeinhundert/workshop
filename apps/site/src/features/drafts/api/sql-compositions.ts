import { Array, type DateTime, Effect, Option, Predicate, Result, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import type { CompositionRepository } from '#src/features/drafts/model/composition-repository.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { IdentifierSchema, requireIdentifier } from '#src/shared/model/identifiers.ts';
import { NotFoundError, StorageConflictError } from '#src/shared/model/studio-failures.ts';

/**
 * Most drafts returned by a listing.
 */
const LISTED_DRAFTS_LIMIT = 30;

/**
 * How often marking a draft as submitted retries after a concurrent write.
 */
const CONFLICT_RETRIES = 3;

/**
 * A draft encoded as the JSON text of its row.
 */
const DraftBodySchema = Schema.fromJsonString(Composition);

/**
 * A draft row as stored: its body still as JSON text, so a compare-and-swap can match it exactly.
 */
const StoredRowSchema = Schema.Struct({
  body: Schema.String,
});

/**
 * A draft row decoded into its draft.
 */
const DraftRowSchema = Schema.Struct({
  body: DraftBodySchema,
});

/**
 * Decodes a draft from the JSON text of its row.
 */
const decodeBody = Schema.decodeEffect(DraftBodySchema);

/**
 * Encodes a draft as the JSON text of its row.
 */
const encodeBody = Schema.encodeEffect(DraftBodySchema);

/**
 * Fails with NotFoundError when no draft row was found.
 */
const requireStoredDraft = <Row>(stored: Option.Option<Row>): Result.Result<Row, NotFoundError> => {
  return Result.fromOption(stored, () => {
    return NotFoundError.make({
      message: 'Composition not found',
    });
  });
};

/**
 * Fails with StorageConflictError when a compare-and-swap update changed no row.
 */
const requireSwapped = (updated: readonly unknown[]): Result.Result<void, StorageConflictError> => {
  if (Array.isReadonlyArrayEmpty(updated)) {
    return Result.fail(
      StorageConflictError.make({
        message: 'Draft changed concurrently; retry the same operation',
      }),
    );
  }

  return Result.void;
};

/**
 * Composition repository backed by the `drafts` table, scoped to one user.
 */
export class SqlCompositions implements CompositionRepository {
  /**
   * Reads the row of one draft with its body as stored, or none.
   */
  readonly findRow = findOneOption({
    execute: (draftId: string) => {
      return this.sql`SELECT body FROM drafts WHERE user_id = ${this.userId} AND id = ${draftId}`;
    },
    Request: IdentifierSchema,
    Result: StoredRowSchema,
  });

  /**
   * Loads a draft, or none when it does not exist.
   */
  readonly get = Effect.fn('SqlCompositions.get')(
    {
      self: this,
    },
    function* (id: string) {
      const draftId = yield* domain(() => {
        return requireIdentifier(id);
      });

      const row = yield* this.findRow(draftId);

      return yield* Effect.transposeOption(
        Option.map(row, (found) => {
          return decodeBody(found.body);
        }),
      );
    },
    Effect.mapError(failure),
  );

  readonly sql: SqlClient;

  readonly userId: string;

  /**
   * Answers whether the user has a draft under the id, reading none of its body.
   */
  readonly has = Effect.fn('SqlCompositions.has')(
    {
      self: this,
    },
    function* (id: string) {
      const draftId = yield* domain(() => {
        return requireIdentifier(id);
      });

      const found = yield* this.sql`SELECT 1 FROM drafts WHERE user_id = ${this.userId} AND id = ${draftId}`;

      return Array.isReadonlyArrayNonEmpty(found);
    },
    Effect.mapError(failure),
  );

  /**
   * Reads the user's draft rows in id order, up to the listing limit.
   */
  readonly listRows = findAll({
    execute: () => {
      return this.sql`SELECT body FROM drafts WHERE user_id = ${this.userId} ORDER BY id LIMIT ${LISTED_DRAFTS_LIMIT}`;
    },
    Request: Schema.Void,
    Result: DraftRowSchema,
  });

  /**
   * Records a submitted generation on the stored draft: it applies the domain change to the draft as read and swaps
   * the row only while it still holds that body, retrying when another request changed the draft meanwhile.
   */
  readonly markSubmitted = Effect.fn('SqlCompositions.markSubmitted')(
    {
      self: this,
    },
    function* (id: string, requestId: string, now: DateTime.Utc) {
      const draftId = yield* domain(() => {
        return requireIdentifier(id);
      });

      const stored = yield* this.findRow(draftId).pipe(Effect.mapError(failure));

      const row = yield* domain(() => {
        return requireStoredDraft(stored);
      });

      const current = yield* decodeBody(row.body).pipe(Effect.mapError(failure));
      const body = yield* encodeBody(current.markSubmitted(requestId, now)).pipe(Effect.mapError(failure));

      const updated = yield* this.sql`UPDATE drafts SET body = ${body} WHERE user_id = ${this.userId} AND id = ${draftId} AND body = ${row.body} RETURNING id`.pipe(Effect.mapError(failure));

      yield* domain(() => {
        return requireSwapped(updated);
      });
    },
    Effect.retry({
      times: CONFLICT_RETRIES,
      while: Predicate.isTagged('StorageConflictError'),
    }),
  );

  /**
   * Writes the draft, replacing any stored version.
   */
  readonly save = Effect.fn('SqlCompositions.save')(
    {
      self: this,
    },
    function* (composition: Composition) {
      const body = yield* encodeBody(composition);

      yield* this.sql`INSERT INTO drafts ${this.sql.insert({
        body,
        id: composition.id,
        userId: this.userId,
      })} ON CONFLICT (user_id, id) DO UPDATE SET body = excluded.body`;
    },
    Effect.mapError(failure),
  );

  /**
   * Lists the user's drafts in id order, up to the listing limit.
   */
  get list() {
    return this.listRows().pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Array.map((row) => {
          return row.body;
        }),
      }),
    );
  }

  /**
   * Stores the drafts of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.sql = database.sql;
    this.userId = userId;
  }
}
