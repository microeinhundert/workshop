import { Array, type DateTime, Effect, Option, Predicate, Result, Schema, Struct } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findAll, findOneOption } from 'effect/sql/SqlSchema';

import type { CompositionRepository } from '#src/features/drafts/model/composition-repository.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import { claimSubmission, type SubmissionClaim } from '#src/features/drafts/model/submission-claim.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import { type DraftId, DraftIdSchema, type RequestId, type UserId } from '#src/shared/model/identifiers.ts';
import { NotFoundError, StorageConflictError, type ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Most drafts returned by a listing.
 */
const LISTED_DRAFTS_LIMIT = 30;

/**
 * How often a change to a stored draft retries after a concurrent write.
 */
const CONFLICT_RETRIES = 3;

/**
 * A domain change to a stored draft, which may refuse the draft as it is.
 */
type DraftChange = (draft: Composition) => Result.Result<Composition, ValidationError>;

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

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Answers whether the user has a draft under the id, reading none of its body.
   */
  readonly has = Effect.fn('SqlCompositions.has')(
    {
      self: this,
    },
    function* (draftId: DraftId) {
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
        onSuccess: Array.map(Struct.get('body')),
      }),
    );
  }

  /**
   * Applies a domain change to the stored draft as read and swaps the row only while it still holds that body,
   * retrying when another request changed the draft meanwhile.
   */
  private readonly swap = Effect.fn('SqlCompositions.swap')(
    {
      self: this,
    },
    function* (draftId: DraftId, change: DraftChange) {
      const stored = yield* this.findRow(draftId).pipe(Effect.mapError(failure));

      const row = yield* domain(() => {
        return requireStoredDraft(stored);
      });

      const current = yield* decodeBody(row.body).pipe(Effect.mapError(failure));

      const changed = yield* domain(() => {
        return change(current);
      });

      const body = yield* encodeBody(changed).pipe(Effect.mapError(failure));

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
   * Stores the drafts of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.sql = database.sql;
    this.userId = userId;
  }

  /**
   * Claims the stored draft for the individual generation submitted from it; a draft that another standing request
   * already claimed is refused.
   */
  readonly claimSubmission = (draftId: DraftId, claim: SubmissionClaim, now: DateTime.Utc) => {
    return this.swap(draftId, (draft) => {
      return claimSubmission(draft, claim, now);
    });
  };

  /**
   * Records a generation group submitted from the stored draft as its submitted request.
   */
  readonly markSubmitted = (draftId: DraftId, requestId: RequestId, now: DateTime.Utc) => {
    return this.swap(draftId, (draft) => {
      return Result.succeed(draft.markSubmitted(requestId, now));
    });
  };
}
