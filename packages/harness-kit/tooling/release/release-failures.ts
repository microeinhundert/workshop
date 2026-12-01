import { Schema } from 'effect';

/**
 * A release was asked for with a tag that names no version or another version than the package manifest's `version`,
 * the one source of the version.
 */
export class ReleaseTagMismatch extends Schema.TaggedError<
  ReleaseTagMismatch,
  {
    readonly brand: unique symbol;
  }
>()('ReleaseTagMismatch', {
  message: Schema.String,
}) {}
