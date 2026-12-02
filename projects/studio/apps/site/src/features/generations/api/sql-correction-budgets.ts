import { Array, Effect } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { MAX_VERIFICATION_RETRIES } from '#src/features/drafts/model/generation-mode.ts';
import { generationRowKey } from '#src/features/generations/api/generation-row-key.ts';
import type { CorrectionAttempt, CorrectionBudgetRepository } from '#src/features/generations/model/correction-budget-repository.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import type { GenerationRef, UserId } from '#src/shared/model/identifiers.ts';

/**
 * Keeps one user's verification budgets in the `correction_attempts` table, one row per attempt holding a slot. A
 * reservation is one statement that inserts the attempt only while its root has a free slot, so concurrent
 * corrections of one output never exceed the budget; a release deletes the attempt's row.
 */
export class SqlCorrectionBudgets implements CorrectionBudgetRepository {
  readonly sql: SqlClient;

  /**
   * Gives back the slot an attempt holds, if it holds one.
   */
  readonly release = Effect.fn('SqlCorrectionBudgets.release')(
    {
      self: this,
    },
    function* (ref: GenerationRef) {
      yield* this.sql`DELETE FROM correction_attempts WHERE ${generationRowKey(this, ref)}`;
    },
    Effect.mapError(failure),
  );

  readonly userId: UserId;

  /**
   * Takes a slot of the attempt's root unless the attempt already holds one, answering whether it holds one now.
   */
  readonly reserve = Effect.fn('SqlCorrectionBudgets.reserve')(
    {
      self: this,
    },
    function* ({ ref, root }: CorrectionAttempt) {
      yield* this.sql`INSERT INTO correction_attempts (user_id, draft_id, request_id, root_draft_id, root_request_id)
        SELECT ${this.userId}, ${ref.draftId}, ${ref.requestId}, ${root.draftId}, ${root.requestId}
        WHERE (SELECT COUNT(*) FROM correction_attempts
          WHERE user_id = ${this.userId} AND root_draft_id = ${root.draftId} AND root_request_id = ${root.requestId}) < ${MAX_VERIFICATION_RETRIES}
        ON CONFLICT DO NOTHING`;

      const held = yield* this.sql`SELECT request_id FROM correction_attempts WHERE ${generationRowKey(this, ref)}`;

      return Array.isReadonlyArrayNonEmpty(held);
    },
    Effect.mapError(failure),
  );

  /**
   * Keeps the verification budgets of the given user's database.
   */
  constructor({ database, userId }: UserDatabase) {
    this.sql = database.sql;
    this.userId = userId;
  }
}
