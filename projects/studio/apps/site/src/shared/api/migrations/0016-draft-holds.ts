import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * Existing drafts and the frozen drafts of groups have no explicit hold. Individual generation inputs
 * contain only generation settings, so they never inherit draft holds.
 */
export const draftHoldsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [
    sqlClient`UPDATE drafts SET body = json_set(body, '$.held', json('false'))`,
    sqlClient`UPDATE generations SET body = json_set(body, '$.input.held', json('false'))
        WHERE kind = 'group' AND json_type(body, '$.input') = 'object'`,
  ];
});
