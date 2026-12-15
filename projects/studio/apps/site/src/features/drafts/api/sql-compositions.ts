import { Array, Effect, Option, Predicate, Result, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import type { CompositionRepository, DraftChange, DraftCheck } from '#src/features/drafts/model/composition-repository.ts';
import { compositionNotFound } from '#src/features/drafts/model/composition-not-found.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type DraftId, DraftIdSchema, type UserId } from '#src/shared/model/identifiers.ts';
import { type NotFoundError, StorageConflictError, type StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Most drafts returned by a listing.
 */
const LISTED_DRAFTS_LIMIT = 30;

/**
 * How often a change to a stored draft retries after a concurrent write.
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
  return Result.fromOption(stored, compositionNotFound);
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
 * Applies a change to the stored draft as read and swaps the row only while it still holds that body.
 */
const swapDraft = Effect.fnUntraced(function* <Failure, Requirements>(drafts: SqlCompositions, draftId: DraftId, change: DraftChange<Failure, Requirements>) {
  const stored = yield* drafts.findRow(draftId).pipe(Effect.mapError(failure));

  const row = yield* domain(() => {
    return requireStoredDraft(stored);
  });

  const current = yield* decodeBody(row.body).pipe(Effect.mapError(failure));
  const changed = yield* change(current);
  const body = yield* encodeBody(changed).pipe(Effect.mapError(failure));
  const updated = yield* drafts.sql`UPDATE drafts SET body = ${body} WHERE user_id = ${drafts.userId} AND id = ${draftId} AND body = ${row.body} RETURNING id`.pipe(Effect.mapError(failure));

  yield* domain(() => {
    return requireSwapped(updated);
  });

  return changed;
});

/**
 * Deletes the stored draft as read once the check passed it, and only while the row still holds that body.
 */
const discardDraft = Effect.fnUntraced(function* <Failure, Requirements>(drafts: SqlCompositions, draftId: DraftId, check: DraftCheck<Failure, Requirements>) {
  const stored = yield* drafts.findRow(draftId).pipe(Effect.mapError(failure));

  const row = yield* domain(() => {
    return requireStoredDraft(stored);
  });

  const current = yield* decodeBody(row.body).pipe(Effect.mapError(failure));
  yield* check(current);
  const deleted = yield* drafts.sql`DELETE FROM drafts WHERE user_id = ${drafts.userId} AND id = ${draftId} AND body = ${row.body} RETURNING id`.pipe(Effect.mapError(failure));

  yield* domain(() => {
    return requireSwapped(deleted);
  });

  return current;
});

/**
 * Changes the stored draft, applying the change again to the newer draft when another request wrote first.
 */
const changeStored = Effect.fn('SqlCompositions.changeStored')(function* <Failure, Requirements>(drafts: SqlCompositions, draftId: DraftId, change: DraftChange<Failure, Requirements>): Effect.fn.Return<Composition, Failure | StudioFailure, Requirements> {
  return yield* swapDraft(drafts, draftId, change).pipe(
    Effect.retry({
      times: CONFLICT_RETRIES,
      while: Predicate.isTagged('StorageConflictError'),
    }),
  );
});

/**
 * Deletes the stored draft, checking the newer draft again when another request wrote first.
 */
const discardStored = Effect.fn('SqlCompositions.discardStored')(function* <Failure, Requirements>(drafts: SqlCompositions, draftId: DraftId, check: DraftCheck<Failure, Requirements>): Effect.fn.Return<Composition, Failure | StudioFailure, Requirements> {
  return yield* discardDraft(drafts, draftId, check).pipe(
    Effect.retry({
      times: CONFLICT_RETRIES,
      while: Predicate.isTagged('StorageConflictError'),
    }),
  );
});

/**
 * Composition repository backed by the `drafts` table, scoped to one user.
 */
export class SqlCompositions implements CompositionRepository {
  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Stores a new draft; an id that is already taken is refused rather than replaced.
   */
  readonly add = Effect.fn('SqlCompositions.add')(
    {
      self: this,
    },
    function* (composition: Composition) {
      const body = yield* encodeBody(composition);

      yield* this.sql`INSERT INTO drafts ${this.sql.insert({
        body,
        id: composition.id,
        userId: this.userId,
      })}`;
    },
    Effect.mapError(failure),
  );

  /**
   * Reads the row of one draft with its body as stored, or none.
   */
  readonly findRow = findOneOption({
    execute: (draftId: typeof DraftIdSchema.Encoded) => {
      return this.sql`SELECT body FROM drafts WHERE user_id = ${this.userId} AND id = ${draftId}`;
    },
    Request: DraftIdSchema,
    Result: StoredRowSchema,
  });

  /**
   * Loads a draft, or none when it does not exist.
   */
  readonly get = Effect.fn('SqlCompositions.get')(
    {
      self: this,
    },
    function* (draftId: DraftId) {
      const row = yield* this.findRow(draftId);

      return yield* Effect.transposeOption(
        Option.map(row, (found) => {
          return decodeBody(found.body);
        }),
      );
    },
    Effect.mapError(failure),
  );

  /**
   * Answers whether the user has a draft under the id, reading none of its body.
   */
  readonly has = Effect.fn('SqlCompositions.has')(
    {
      self: this,
    },
    function* (draftId: DraftId) {
      const found = yield* this.sql`SELECT 1 FROM drafts WHERE user_id = ${this.userId} AND id = ${draftId} LIMIT 1`;

      return Array.isReadonlyArrayNonEmpty(found);
    },
    Effect.mapError(failure),
  );

  /**
   * Reads the rows of the drafts the user changed last, the latest first and up to the listing limit. A draft's body
   * holds the time of its last change (`updated` of `Composition`) as ISO text of one form, which sorts as time; the id
   * settles a tie.
   */
  readonly listRows = findAll({
    execute: () => {
      return this.sql`SELECT body FROM drafts WHERE user_id = ${this.userId} ORDER BY json_extract(body, '$.updated') DESC, id LIMIT ${LISTED_DRAFTS_LIMIT}`;
    },
    Request: Schema.Void,
    Result: DraftRowSchema,
  });

  /**
   * Lists the drafts the user changed last, the latest first and up to the listing limit.
   */
  get list() {
    return this.listRows().pipe(
      Effect.mapBoth({
        onFailure: failure,
        onSuccess: Array.map(Struct.get('body')),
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

  /**
   * Changes the stored draft from what it holds, applying the change again when another request wrote first.
   */
  change<Failure, Requirements>(draftId: DraftId, change: DraftChange<Failure, Requirements>) {
    return changeStored(this, draftId, change);
  }

  /**
   * Deletes the stored draft once the check passed it, from what it holds: a draft another request changed meanwhile is
   * checked again and not deleted from the body the check saw.
   */
  discard<Failure, Requirements>(draftId: DraftId, check: DraftCheck<Failure, Requirements>) {
    return discardStored(this, draftId, check);
  }
}
