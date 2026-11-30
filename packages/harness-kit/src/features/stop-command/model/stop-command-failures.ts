import { Schema } from 'effect';

/**
 * A stop command could not run, or was stopped by a signal; its message names the command and why.
 */
export class StopCommandFailed extends Schema.TaggedError<
  StopCommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('StopCommandFailed', {
  message: Schema.String,
}) {}
