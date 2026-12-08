import { Query } from '@effect/ui';

/**
 * The invalidation tag of every query that shows generations: a command that creates, repeats or deletes one names it
 * in its `invalidates`, so once the command's run ends, however it ends, each watched entry of such a query refetches
 * at once or reopens its stream, a fetch in flight restarts, and every other entry is marked stale (its stream closed)
 * and refetches the next time it is asked for.
 */
export const GENERATIONS_TAG = Query.Tag('generations');

/**
 * The invalidation tag of every query that shows favorite marks: marking or unmarking a favorite names it in its
 * `invalidates`, so once the command's run ends, however it ends, each watched entry of such a query refetches at
 * once, a fetch in flight restarts, and every other entry is marked stale and refetches the next time it is asked for.
 */
export const FAVORITES_TAG = Query.Tag('favorites');

/**
 * The tags of the queries that show saved generations with their favorite marks.
 */
export const SAVED_GENERATION_TAGS = [GENERATIONS_TAG, FAVORITES_TAG];

/**
 * The invalidation tag of the queries that show the snapshots a person saved as favorites: favoriting, unfavoriting and
 * rating name it in their `invalidates`.
 */
export const SNAPSHOT_FAVORITES_TAG = Query.Tag('snapshot-favorites');

/**
 * The invalidation tag of the query that shows the snapshots a person rejected.
 */
export const SNAPSHOT_REJECTIONS_TAG = Query.Tag('snapshot-rejections');

/**
 * The invalidation tag of the queries that show the snapshot collections, their members and which snapshots are in
 * which: every save that makes, renames or deletes a collection, or adds or removes a snapshot, names it.
 */
export const SNAPSHOT_COLLECTIONS_TAG = Query.Tag('snapshot-collections');

/**
 * The invalidation tag of the query that shows the search defaults a person saved.
 */
export const SNAPSHOT_PREFERENCES_TAG = Query.Tag('snapshot-preferences');

/**
 * The invalidation tag of the queries that show the user's data and that no other tag reaches, such as the progress of
 * one generation: only erasing all their data names it, so no other command reopens those streams.
 */
export const USER_DATA_TAG = Query.Tag('user-data');

/**
 * Every tag a query that shows the user's stored data carries: erasing all their data names them in its
 * `invalidates`, so no cached listing, favorite mark or snapshot choice outlives the data it shows.
 */
export const ERASED_TAGS = [GENERATIONS_TAG, FAVORITES_TAG, SNAPSHOT_FAVORITES_TAG, SNAPSHOT_REJECTIONS_TAG, SNAPSHOT_COLLECTIONS_TAG, SNAPSHOT_PREFERENCES_TAG, USER_DATA_TAG];
