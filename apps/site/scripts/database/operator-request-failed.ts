import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * An operator request to the Site could not finish: its settings are missing, the Site could not be reached, refused
 * the request, answered too late or answered something other than the endpoint's JSON (a migration status or the
 * R2 copy progress). `Command.run` prints the
 * failure once to standard error, through its user message.
 */
export class OperatorRequestFailed extends Schema.TaggedError<
  OperatorRequestFailed,
  {
    readonly brand: unique symbol;
  }
>()('OperatorRequestFailed', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failed request: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
