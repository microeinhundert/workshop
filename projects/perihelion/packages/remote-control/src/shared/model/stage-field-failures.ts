import { Schema } from 'effect';

/**
 * A field of the client's schema has no field of its name on the wire, so its reference could not tell a request how to
 * write it: a wire schema that renames a field otherwise than the stage's C++ names one.
 */
export class StageFieldUnnamed extends Schema.TaggedError<
  StageFieldUnnamed,
  {
    readonly brand: unique symbol;
  }
>()('StageFieldUnnamed', {
  message: Schema.String,
}) {}
