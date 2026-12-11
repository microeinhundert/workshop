import { Schema } from 'effect';

/**
 * A run was asked for Checks by ids no entry of the configuration has: a misspelt `--check` would otherwise run nothing
 * and pass. It names the unknown ids and, in its fix, the ids the configuration has.
 */
export class ChecksUnknown extends Schema.TaggedError<
  ChecksUnknown,
  {
    readonly brand: unique symbol;
  }
>()('ChecksUnknown', {
  fix: Schema.NonEmptyString,
  ids: Schema.Array(Schema.String),
  message: Schema.NonEmptyString,
}) {}
