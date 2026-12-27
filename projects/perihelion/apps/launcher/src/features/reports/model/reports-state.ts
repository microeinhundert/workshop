import { Schema } from 'effect';

/**
 * Whether the Launcher reports what goes wrong to its makers: `unavailable` where this build has no address to report
 * to, so there is nothing to ask, and otherwise what the person chose, `unasked` until then. Only `agreed` sends.
 */
export const ReportsState = Schema.Literals(['agreed', 'declined', 'unasked', 'unavailable']);

/**
 * Whether the Launcher reports what goes wrong to its makers.
 */
export type ReportsState = typeof ReportsState.Type;
