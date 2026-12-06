import { Effect } from 'effect';
import { SqlClient } from 'effect/sql/SqlClient';

/**
 * The Walk through option as a JSON object expression, the answer that replaces a stored Walk through and verify one.
 */
const walkThroughAnswer = (sql: SqlClient) => {
  return sql`json_object('details', 'Choose the creative details step by step, then generate one image.', 'id', 'walk_through', 'label', 'Walk through')`;
};

/**
 * Gives every draft the Walk through answer where it holds the Walk through and verify one.
 */
const draftAnswers = (sql: SqlClient) => {
  return sql`UPDATE drafts SET body = json_set(body, '$.answers.generationMode', ${walkThroughAnswer(sql)})
    WHERE json_extract(body, '$.answers.generationMode.id') = 'walk_through_and_verify'`;
};

/**
 * Gives every generation and group input the Walk through answer where it holds the Walk through and verify one.
 */
const inputAnswers = (sql: SqlClient) => {
  return sql`UPDATE generations SET body = json_set(body, '$.input.answers.generationMode', ${walkThroughAnswer(sql)})
    WHERE json_extract(body, '$.input.answers.generationMode.id') = 'walk_through_and_verify'`;
};

/**
 * Removes the correction key from every draft that holds one.
 */
const draftCorrections = (sql: SqlClient) => {
  return sql`UPDATE drafts SET body = json_remove(body, '$.correction') WHERE json_type(body, '$.correction') IS NOT NULL`;
};

/**
 * Removes the correction key from every generation and group input that holds one.
 */
const inputCorrections = (sql: SqlClient) => {
  return sql`UPDATE generations SET body = json_remove(body, '$.input.correction') WHERE json_type(body, '$.input.correction') IS NOT NULL`;
};

/**
 * Drops the correction attempts table migration 0007 created for the verification budgets.
 */
const dropCorrectionAttemptsTable = (sql: SqlClient) => {
  return sql`DROP TABLE correction_attempts`;
};

/**
 * Walk through only: every stored draft and every generation or group input names one of the two generation modes
 * and holds no correction, and no table keeps a verification budget.
 */
export const walkThroughOnlyMigration = Effect.gen(function* () {
  const sqlClient = yield* SqlClient;

  return [draftAnswers(sqlClient), draftCorrections(sqlClient), inputAnswers(sqlClient), inputCorrections(sqlClient), dropCorrectionAttemptsTable(sqlClient)];
});
