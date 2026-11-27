import { Query } from '@effect/ui';

/**
 * The invalidation tag of every query that shows generations: a command that creates, repeats or deletes one
 * invalidates it, as the `generations` reactivity key does for the Remix pages.
 */
export const GENERATIONS_TAG = Query.Tag('generations');

/**
 * The invalidation tag of every query that shows favorite marks: marking or unmarking a favorite invalidates it, as the
 * `favorites` reactivity key does for the Remix pages.
 */
export const FAVORITES_TAG = Query.Tag('favorites');

/**
 * The tags of the queries that show saved generations with their favorite marks.
 */
export const SAVED_GENERATION_TAGS = [GENERATIONS_TAG, FAVORITES_TAG];
