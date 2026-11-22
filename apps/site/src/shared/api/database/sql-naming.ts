import { String } from 'effect';

/**
 * How Studio's camelCase fields meet the database's snake_case columns: queries write `draftId` as `draft_id`, and
 * rows read `draft_id` back as `draftId`. Every SQL client Studio opens uses it, so adapters name fields once.
 */
export const SQL_NAMING = {
  transformQueryNames: String.camelToSnake,
  transformResultNames: String.snakeToCamel,
};
