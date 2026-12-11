import { Schema } from 'effect';

/**
 * The command tree listed no command, so the reference has no root command to read the global flags from.
 */
export class ReferenceRootMissing extends Schema.TaggedError<
  ReferenceRootMissing,
  {
    readonly brand: unique symbol;
  }
>()('ReferenceRootMissing', {
  message: Schema.String,
}) {}
