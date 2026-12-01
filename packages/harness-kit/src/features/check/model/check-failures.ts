import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * `harness-kit config check` found problems: the configuration cannot be used, an adapter does not answer
 * `capabilities`, or the settings file's hook entries drifted from the configuration. Its message names each problem
 * and its fix; the command line prints it to standard error.
 */
export class ConfigCheckFailed extends Schema.TaggedError<
  ConfigCheckFailed,
  {
    readonly brand: unique symbol;
  }
>()('ConfigCheckFailed', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failed check: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
