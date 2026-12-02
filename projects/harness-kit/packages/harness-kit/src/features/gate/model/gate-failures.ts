import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A gate run could not do its own work: `sh` could not be run or did not answer as the kit reads it. Its message says
 * which step and why; the command line exits with 2.
 */
export class GateFailed extends Schema.TaggedError<
  GateFailed,
  {
    readonly brand: unique symbol;
  }
>()('GateFailed', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * `gate run` was called in a way it cannot run: a name with other characters than letters, digits, `.`, `_` and `-`,
 * a time limit that is not a whole number of seconds above 0 written without a leading zero, or no command after `--`.
 * The command line exits with 2.
 */
export class GateRunInvalid extends Schema.TaggedError<
  GateRunInvalid,
  {
    readonly brand: unique symbol;
  }
>()('GateRunInvalid', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the call: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
