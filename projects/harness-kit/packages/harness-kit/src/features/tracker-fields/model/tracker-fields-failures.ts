import { Schema } from 'effect';

/**
 * The user's override file exists but cannot be read, or is not JSON of the required fields' form. Its message names
 * the file and the problem; the check fails by its fail mode rather than check without the override.
 */
export class OverrideFileUnreadable extends Schema.TaggedError<
  OverrideFileUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('OverrideFileUnreadable', {
  message: Schema.String,
  path: Schema.String,
}) {}
