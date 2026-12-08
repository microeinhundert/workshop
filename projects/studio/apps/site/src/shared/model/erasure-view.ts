import { Schema } from 'effect';

/**
 * The answer to erasing all of a user's data: that it is erased.
 */
export const ErasureSchema = Schema.Struct({
  erased: Schema.Literal(true),
});
