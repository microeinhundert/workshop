import { Effect, Option, Schema } from 'effect';
import type { SqlClient } from 'effect/sql/SqlClient';
import { findOneOption } from 'effect/sql/SqlSchema';

import { STARTING_PROGRESS, type StoredR2CopyProgress, StoredR2CopyProgressSchema } from '#src/app/r2-copy/model/r2-copy-progress.ts';

/**
 * The progress encoded as the JSON text of its row.
 */
const ProgressBodySchema = Schema.fromJsonString(StoredR2CopyProgressSchema);

/**
 * Decodes the progress from the JSON text of its row.
 */
const decodeBody = Schema.decodeEffect(ProgressBodySchema);

/**
 * Encodes the progress as the JSON text of its row.
 */
const encodeBody = Schema.encodeEffect(ProgressBodySchema);

/**
 * The progress row as stored, its body still as JSON text, so a write can require that it is unchanged.
 */
const StoredRowSchema = Schema.Struct({
  body: Schema.String,
});

/**
 * The progress a page starts from: the stored progress and the row text it was read from, none before the first page.
 */
export interface ReadProgress {
  readonly progress: StoredR2CopyProgress;
  readonly storedBody: Option.Option<string>;
}

/**
 * The progress of the copy of the R2 records in the one row of the `r2_copy_progress` table.
 */
export class SqlR2CopyProgress {
  /**
   * Reads the progress row with its body as stored, or none before the first page.
   */
  readonly findRow = findOneOption({
    execute: () => {
      return this.sql`SELECT body FROM r2_copy_progress WHERE id = 1`;
    },
    Request: Schema.Void,
    Result: StoredRowSchema,
  });

  /**
   * Reads the progress a page starts from: the stored progress, or the starting progress before the first page.
   */
  readonly read = Effect.gen(
    {
      self: this,
    },
    function* () {
      const row = yield* this.findRow();

      const storedBody = Option.map(row, (found) => {
        return found.body;
      });

      const progress = yield* Option.match(storedBody, {
        onNone: () => {
          return Effect.succeed(STARTING_PROGRESS);
        },
        onSome: decodeBody,
      });

      return {
        progress,
        storedBody,
      } satisfies ReadProgress;
    },
  );

  readonly sql: SqlClient;

  /**
   * The statement that stores the progress after a page, only while the row still holds the progress the page started
   * from, so of two runs copying the same page only one counts it.
   */
  readonly write = Effect.fnUntraced(
    {
      self: this,
    },
    function* (from: ReadProgress, next: StoredR2CopyProgress) {
      const body = yield* encodeBody(next);

      const row = this.sql.insert({
        body,
        id: 1,
      });

      return Option.match(from.storedBody, {
        onNone: () => {
          return this.sql`INSERT INTO r2_copy_progress ${row} ON CONFLICT DO NOTHING`;
        },
        onSome: (storedBody) => {
          return this.sql`INSERT INTO r2_copy_progress ${row} ON CONFLICT (id) DO UPDATE SET body = excluded.body WHERE r2_copy_progress.body = ${storedBody}`;
        },
      });
    },
  );

  /**
   * Keeps the progress through the given SQL client.
   */
  constructor(sql: SqlClient) {
    this.sql = sql;
  }
}
