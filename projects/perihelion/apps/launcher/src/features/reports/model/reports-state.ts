import { Schema } from 'effect';

/**
 * Whether the Launcher reports what goes wrong to its makers: `unavailable` where this build has
 * no address to report to, so there is nothing to ask, and otherwise what the person chose,
 * `unasked` until then. A no is `declinedUnkept` while it could not be kept and a yes from before
 * may still be, which the Launcher would go by when it is next opened. Only `agreed` sends.
 */
export const ReportsState = Schema.Literals(['agreed', 'declined', 'declinedUnkept', 'unasked', 'unavailable']);

/**
 * Whether the Launcher reports what goes wrong to its makers.
 */
export type ReportsState = typeof ReportsState.Type;
