import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * Gives every stored group projection that names no submission times an empty list of them, the projection
 * `SavedProjectionSchema` reads: a projection saved without them recorded no member as submitting.
 */
const projectionSubmissionTimes = (sql: SqlClient) => {
  return sql`UPDATE generations SET body = json_set(body, '$.projection.submittedAt', json('[]'))
    WHERE kind = 'group' AND json_type(body, '$.projection') = 'object' AND json_type(body, '$.projection.submittedAt') IS NULL`;
};

/**
 * Projection submission times: every stored group projection lists the times its submitting members were created.
 */
export const projectionSubmissionTimesMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [projectionSubmissionTimes(sqlClient)];
});
