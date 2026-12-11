import { Schema } from 'effect';

/**
 * The options of a Check that reads everything it needs from the configuration's description of the repository: none,
 * so an entry that writes any is refused.
 */
export const NoOptionsSchema = Schema.Struct({});
