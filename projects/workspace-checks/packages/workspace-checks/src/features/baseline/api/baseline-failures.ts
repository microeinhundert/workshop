import { Schema } from 'effect';

/**
 * The baseline file exists but does not hold a baseline: it is not JSON, or not the subjects of each entry's
 * Violations as lists of strings by entry id.
 */
export class BaselineInvalid extends Schema.TaggedError<
  BaselineInvalid,
  {
    readonly brand: unique symbol;
  }
>()('BaselineInvalid', {
  file: Schema.String,
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {}
