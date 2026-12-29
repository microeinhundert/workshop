import { Schema } from 'effect';

/**
 * A stop command could not run, was stopped by a signal, or did not end in
 * time where its Policy fails open; its message names the command and why.
 */
export class StopCommandFailed extends Schema.TaggedError<
  StopCommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('StopCommandFailed', {
  message: Schema.String,
}) {}
