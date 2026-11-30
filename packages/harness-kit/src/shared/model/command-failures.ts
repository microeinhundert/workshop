import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A command other than a hook (such as `tracker create`) could not do its work, with the exit code the process ends
 * with: 1 when the remote refused or its answer cannot be trusted, 2 when the command was used wrongly or cannot run on
 * this machine, as the reference harness's scripts exit. `Command.run` prints its message to standard error. A hook
 * never fails with it, so a hook still ends only with 0 or 2.
 */
export class CommandFailed extends Schema.TaggedError<
  CommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('CommandFailed', {
  exitCode: Schema.Literals([1, 2]),
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
