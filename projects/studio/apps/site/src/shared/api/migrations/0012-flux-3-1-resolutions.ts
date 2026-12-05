import { Array, Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * A stored record body field that holds an output resolution: its table and its JSON path.
 */
interface ResolutionField {
  readonly path: string;
  readonly table: string;
}

/**
 * Every stored field that holds an output resolution: a draft's own, and both the resolution of a generation or group
 * record and the one of the composition it was submitted from.
 */
const RESOLUTION_FIELDS: readonly ResolutionField[] = [
  {
    path: '$.resolution',
    table: 'drafts',
  },
  {
    path: '$.resolution',
    table: 'generations',
  },
  {
    path: '$.input.resolution',
    table: 'generations',
  },
];

/**
 * Gives a field that holds a resolution FLUX 3.1 Image does not offer the nearest one it does: the 768 square tier
 * the smallest megapixel tier, the 1.5k tier two megapixels, and the input's pixel count the first image's.
 */
const nearestResolution = (sql: SqlClient, { path, table }: ResolutionField) => {
  return sql`UPDATE ${sql(table)} SET body = json_set(body, ${path}, CASE json_extract(body, ${path})
      WHEN '768sq' THEN '1MP' WHEN '1.5k' THEN '2MP' WHEN 'match_input' THEN 'match_first_image' END)
    WHERE json_extract(body, ${path}) IN ('768sq', '1.5k', 'match_input')`;
};

/**
 * FLUX 3.1 Image resolutions: every stored draft, generation and group names a resolution FLUX 3.1 Image offers.
 */
export const flux31ResolutionsMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return Array.map(RESOLUTION_FIELDS, (field) => {
    return nearestResolution(sqlClient, field);
  });
});
