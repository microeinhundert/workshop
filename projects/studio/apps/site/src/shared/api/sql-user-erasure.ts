import { Array, DateTime, Effect } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import type { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';
import type { UserErasure } from '#src/shared/model/user-erasure.ts';

/**
 * Every table that holds a user's rows, beside `drafts`, which the fence deletes first. A table a migration adds
 * belongs here (`sql-user-erasure.test.ts` fails for a table with a `user_id` column that is in neither place).
 */
export const ERASED_TABLES = ['generations', 'preview_dimensions', 'credentials', 'snapshot_favorites', 'snapshot_rejections', 'snapshot_preferences', 'snapshot_collection_members', 'snapshot_collections'];

/**
 * Erases one user's data from the database and the R2 bucket. The fence is one statement, so it applies entirely or not
 * at all: it deletes the user's drafts only while no generation or group that was not deleted was created since the
 * given time and no draft names a request that claimed it after that time and has no generation row. Every write path
 * of a paid submission is bounded by the submission deadline, so after the fence a request that started before it has
 * ended or been refused, and none can start, since a draft is needed to claim.
 */
export class SqlUserErasure implements UserErasure {
  readonly database: RecordDatabase;

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Deletes the user's drafts unless they have recent work, and answers whether no draft of the user is left.
   */
  readonly fence = Effect.fn('SqlUserErasure.fence')(
    {
      self: this,
    },
    function* (since: DateTime.Utc) {
      const from = DateTime.formatIso(since);

      yield* this.sql`DELETE FROM drafts WHERE user_id = ${this.userId}
        AND NOT EXISTS (SELECT 1 FROM generations WHERE user_id = ${this.userId} AND status <> 'Deleted' AND created > ${from})
        AND NOT EXISTS (SELECT 1 FROM drafts AS claimed WHERE claimed.user_id = ${this.userId}
          AND json_extract(claimed.body, '$.lastJob') IS NOT NULL AND json_extract(claimed.body, '$.claimedAt') > ${from}
          AND NOT EXISTS (SELECT 1 FROM generations AS recorded WHERE recorded.user_id = claimed.user_id AND recorded.draft_id = claimed.id
            AND recorded.request_id = json_extract(claimed.body, '$.lastJob')))`;

      const remaining = yield* this.sql`SELECT 1 FROM drafts WHERE user_id = ${this.userId} LIMIT 1`;

      return Array.isReadonlyArrayEmpty(remaining);
    },
    Effect.mapError(failure),
  );

  readonly storage: UserStorage;

  /**
   * Deletes every object under the user's storage prefix: uploads, their previews, results and their previews.
   */
  get eraseFiles() {
    return this.storage.removePrefix('').pipe(Effect.mapError(failure));
  }

  /**
   * Deletes the user's rows of every table beside `drafts` in one atomic batch.
   */
  get eraseRecords() {
    const deletions = Array.map(ERASED_TABLES, (table) => {
      return this.sql`DELETE FROM ${this.sql(table)} WHERE user_id = ${this.userId}`;
    });

    return this.database.atomically(deletions).pipe(Effect.asVoid, Effect.mapError(failure));
  }

  /**
   * Erases the data of the given user's database and storage.
   */
  constructor({ database, userId }: UserDatabase, storage: UserStorage) {
    this.database = database;
    this.sql = database.sql;
    this.storage = storage;
    this.userId = userId;
  }
}
