import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * Gives every stored draft that names a request and records no time for its claim one that reads as old: the time the
 * draft was last updated, else the epoch. A group's claim carried no time before, and the readers bound an unrecorded
 * claim by it (`isRecentClaim`, the erasure guard), so a stored claim without one must not read as no claim at all.
 */
const claimTimes = (sql: SqlClient) => {
  return sql`UPDATE drafts SET body = json_set(body, '$.claimedAt', COALESCE(json_extract(body, '$.updated'), '1970-01-01T00:00:00.000Z'))
    WHERE json_extract(body, '$.lastJob') IS NOT NULL AND json_extract(body, '$.claimedAt') IS NULL`;
};

/**
 * Claim times: every stored claim of a draft carries the time it was made, or one that reads as old.
 */
export const claimTimesMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [claimTimes(sqlClient)];
});
