import type { SqlClient } from 'effect/sql/SqlClient';

/**
 * The time a request claimed the `drafts` row a statement aliases `claimed`, as the draft's body holds it (`claimedAt`
 * of `Composition`), or `NULL` for a draft no request claimed.
 */
export const claimTime = (sql: SqlClient) => {
  return sql`json_extract(claimed.body, '$.claimedAt')`;
};

/**
 * The condition that the `drafts` row a statement aliases `claimed` holds a claim without a record: its body names a
 * request (`lastJob` of `Composition`) that has no row in `generations`, so the submission that claimed the draft has
 * not written its record yet, or never will. It is the one place a statement spells the claim fields of a draft's
 * body; the adapters' tests store drafts through the `Composition` schema, so a renamed field fails them.
 */
export const unrecordedClaim = (sql: SqlClient) => {
  return sql`json_extract(claimed.body, '$.lastJob') IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM generations AS recorded WHERE recorded.user_id = claimed.user_id AND recorded.draft_id = claimed.id
      AND recorded.request_id = json_extract(claimed.body, '$.lastJob'))`;
};
