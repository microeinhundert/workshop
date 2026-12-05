import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * Where a stored prompt's layout line starts: a line break and the first layout row, whose first key is `desc`.
 */
const layoutLineStart = (sql: SqlClient) => {
  return sql`instr(json_extract(body, '$.submittedPrompt'), char(10) || '[{"desc":')`;
};

/**
 * Cuts the layout line off every stored prompt of a generation or group: its request sends the layout rows as
 * bounding boxes beside the prompt, and the result details read them from the composition it was submitted with.
 */
const promptsWithoutLayoutLine = (sql: SqlClient) => {
  return sql`UPDATE generations SET body = json_set(body, '$.submittedPrompt', substr(json_extract(body, '$.submittedPrompt'), 1, ${layoutLineStart(sql)} - 1))
    WHERE ${layoutLineStart(sql)} > 0`;
};

/**
 * Prompts without layout line: no stored prompt ends with its layout rows.
 */
export const promptsWithoutLayoutLineMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [promptsWithoutLayoutLine(sqlClient)];
});
