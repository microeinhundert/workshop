import type { SqlClient } from 'effect/sql/SqlClient';

import type { GenerationRefSchema, UserId } from '#src/shared/model/identifiers.ts';

/**
 * One user's rows of the `generations` table, as a repository addresses them.
 */
interface UserRows {
  readonly sql: SqlClient;
  readonly userId: UserId;
}

/**
 * The condition that selects the user's row of one generation or group by its key.
 */
export const generationRowKey = (rows: UserRows, ref: typeof GenerationRefSchema.Encoded) => {
  return rows.sql`user_id = ${rows.userId} AND draft_id = ${ref.draftId} AND request_id = ${ref.requestId}`;
};
