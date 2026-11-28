import { GENERATIONS_TAG } from '#src/shared/rpc/client/query-tags.ts';

/**
 * What every generation command does to the cache once its run ends, however it ends: it invalidates the
 * `GENERATIONS_TAG`, so every query that shows generations reloads.
 */
export const invalidatesGenerations = () => {
  return [GENERATIONS_TAG];
};
