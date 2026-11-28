import { GENERATIONS_TAG } from '#src/shared/rpc/client/query-tags.ts';

/**
 * What every generation command does to the cache once its run ends, however it ends: it refreshes every query that
 * shows generations, as the `generations` reactivity key does for the Remix pages.
 */
export const invalidatesGenerations = () => {
  return [GENERATIONS_TAG];
};
