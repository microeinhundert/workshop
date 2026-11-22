import { AtomRegistry } from 'effect/reactivity';

/**
 * The atom registry of the page: every hydrated component of the page reads and writes its atoms here, so queries,
 * their cache and their invalidations are shared across the page. Components touch it only in the browser, after
 * their first commit; the server renders from the hydrated seed instead.
 */
export const pageRegistry = AtomRegistry.make();
