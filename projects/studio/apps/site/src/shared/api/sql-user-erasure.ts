import { Array, DateTime, Effect, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';

import { liveGenerationRows } from '#src/shared/api/database/live-generation-rows.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import type { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { failure } from '#src/shared/lib/studio-io.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';
import type { UserErasure } from '#src/shared/model/user-erasure.ts';

/**
 * Every table that holds a user's rows, beside `drafts`, which the erasure deletes first. A table a migration adds
 * belongs here (`sql-user-erasure.test.ts` fails for a table with a `user_id` column that is in neither place).
 */
export const ERASED_TABLES = ['generations', 'preview_dimensions', 'credentials', 'snapshot_favorites', 'snapshot_rejections', 'snapshot_preferences', 'snapshot_collection_members', 'snapshot_collections'];

/**
 * The tables the batch deletes from, in its order: the drafts first, so a request that comes after the batch finds no
 * draft to claim.
 */
export const ERASED_RECORD_TABLES = ['drafts', ...ERASED_TABLES];

/**
 * The one row the first statement of the batch answers, a single bit: whether the user has recent work. Anything else
 * fails the erasure, so it never clears files on an answer it does not understand.
 */
const BlockedSchema = Schema.Struct({
  blocked: Schema.BooleanFromBit,
});

/**
 * Decodes the rows the first statement of the batch answers.
 */
const decodeBlocked = Schema.decodeUnknownEffect(Schema.Tuple([BlockedSchema]));

/**
 * Erases one user's data from the database and the R2 bucket. Every deletion of the records is guarded by the same
 * condition, that the user has no recent work (`recentWork`): a generation or group that was not deleted and was
 * created since the given time, or a draft that a request claimed after that time and that has no generation row. The
 * deletions run as one atomic batch, so the condition is judged against the rows as the batch finds them, and a draft
 * created or claimed before the batch is either deleted with the rest or keeps everything in place; the batch deletes
 * the drafts first, so a request that comes after it finds no draft to claim. Every write path of a paid submission is
 * bounded by the submission deadline, so one that started before the given time has ended or been refused. A poll or
 * download of an older generation may still be in flight; it writes no record afterwards, since a save only updates a
 * row that exists (`SqlGenerations.save`), and it removes the original it stored.
 */
export class SqlUserErasure implements UserErasure {
  readonly database: RecordDatabase;

  /**
   * Deletes every object under the user's storage prefix: uploads, their previews, results and their previews.
   */
  readonly eraseFiles: UserErasure['eraseFiles'];

  readonly sql: SqlClient;

  readonly userId: UserId;

  /**
   * Answers whether the user has recent work, as the first statement of the batch read it. When it does, no statement
   * of the batch deleted anything; when it does not, they all ran.
   */
  readonly eraseRecords = Effect.fn('SqlUserErasure.eraseRecords')(
    {
      self: this,
    },
    function* (since: DateTime.Utc) {
      const guard = this.sql`NOT (${this.recentWork(since)})`;

      const deletions = Array.map(ERASED_RECORD_TABLES, (table) => {
        return this.sql`DELETE FROM ${this.sql(table)} WHERE user_id = ${this.userId} AND ${guard}`;
      });

      const results = yield* this.database.atomically([this.sql`SELECT ${this.recentWork(since)} AS blocked`, ...deletions]);
      const [{ blocked }] = yield* decodeBlocked(results[0]);

      return blocked;
    },
    Effect.mapError(failure),
  );

  /**
   * Erases the data of the given user's database and storage.
   */
  constructor({ database, userId }: UserDatabase, storage: UserStorage) {
    this.database = database;
    this.eraseFiles = storage.removePrefix('').pipe(Effect.mapError(failure));
    this.sql = database.sql;
    this.userId = userId;
  }

  /**
   * The condition that the user has work that may still be paid for or recorded.
   */
  recentWork(since: DateTime.Utc) {
    const from = DateTime.formatIso(since);

    return this.sql`(EXISTS (SELECT 1 FROM generations WHERE user_id = ${this.userId} AND ${liveGenerationRows(this.sql)} AND created > ${from})
      OR EXISTS (SELECT 1 FROM drafts AS claimed WHERE claimed.user_id = ${this.userId}
        AND json_extract(claimed.body, '$.lastJob') IS NOT NULL AND json_extract(claimed.body, '$.claimedAt') > ${from}
        AND NOT EXISTS (SELECT 1 FROM generations AS recorded WHERE recorded.user_id = claimed.user_id AND recorded.draft_id = claimed.id
          AND recorded.request_id = json_extract(claimed.body, '$.lastJob'))))`;
  }
}
