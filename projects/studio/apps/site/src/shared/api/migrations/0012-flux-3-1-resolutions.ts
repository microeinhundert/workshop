import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The resolution FLUX 3.1 Image offers nearest to the one a record body holds at `path`: the smallest megapixel tier
 * for the 768 square tier, two megapixels for the 1.5k tier and the first image's pixel count for the input's.
 */
const nearestResolution = (sql: SqlClient, path: string) => {
  return sql`json_set(body, ${path}, CASE json_extract(body, ${path})
    WHEN '768sq' THEN '1MP' WHEN '1.5k' THEN '2MP' WHEN 'match_input' THEN 'match_first_image' END)`;
};

/**
 * Whether a record body holds, at `path`, a resolution FLUX 3.1 Image does not offer.
 */
const holdsRetiredResolution = (sql: SqlClient, path: string) => {
  return sql`json_extract(body, ${path}) IN ('768sq', '1.5k', 'match_input')`;
};

/**
 * Gives every draft the nearest FLUX 3.1 Image resolution to its own.
 */
const draftResolutions = (sql: SqlClient) => {
  return sql`UPDATE drafts SET body = ${nearestResolution(sql, '$.resolution')} WHERE ${holdsRetiredResolution(sql, '$.resolution')}`;
};

/**
 * Gives every generation and group record, at `path`, the nearest FLUX 3.1 Image resolution: its own, or the one of
 * the composition it was submitted from.
 */
const generationResolutions = (sql: SqlClient, path: string) => {
  return sql`UPDATE generations SET body = ${nearestResolution(sql, path)} WHERE ${holdsRetiredResolution(sql, path)}`;
};

/**
 * FLUX 3.1 Image resolutions: every stored draft, generation and group names a resolution FLUX 3.1 Image offers.
 */
export const flux31ResolutionsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [draftResolutions(sqlClient), generationResolutions(sqlClient, '$.resolution'), generationResolutions(sqlClient, '$.input.resolution')];
});
