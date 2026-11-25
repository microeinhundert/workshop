import { Array } from 'effect';

/**
 * Reactivity keys of the queries that show saved generations; every deletion, repeat and group addition invalidates
 * them.
 */
export const GENERATION_KEYS = ['generations'];

/**
 * Reactivity keys of the queries that show whether generations are favorites; every favorite change invalidates them,
 * and leaves the live progress of a group, which shows no saved favorite, running.
 */
export const FAVORITE_KEYS = ['favorites'];

/**
 * Reactivity keys of the saved queries that show generations with their favorite state.
 */
export const SAVED_GENERATION_KEYS = Array.appendAll(GENERATION_KEYS, FAVORITE_KEYS);
