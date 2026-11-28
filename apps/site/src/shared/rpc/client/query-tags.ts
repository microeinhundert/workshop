import { Query } from '@effect/ui';

/**
 * The invalidation tag of every query that shows generations: a command that creates, repeats or deletes one names it
 * in its `invalidates`, so each watched query reloads, or reopens its stream, once the command's run ends.
 */
export const GENERATIONS_TAG = Query.Tag('generations');

/**
 * The invalidation tag of every query that shows favorite marks: marking or unmarking a favorite names it in its
 * `invalidates`, so each such query reloads once the command's run ends.
 */
export const FAVORITES_TAG = Query.Tag('favorites');

/**
 * The tags of the queries that show saved generations with their favorite marks.
 */
export const SAVED_GENERATION_TAGS = [GENERATIONS_TAG, FAVORITES_TAG];
