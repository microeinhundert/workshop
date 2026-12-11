import { Schema } from 'effect';

/**
 * The options of a constructor whose Check takes none, such as one that reads everything it needs from the
 * configuration's description of the repository or from the repository itself: an empty object, so an entry that
 * writes any option is refused.
 */
export const NoOptionsSchema = Schema.Struct({});
