import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The command line asked `new-rule` for a rule it cannot scaffold: a name that is no rule name, a rule of that name
 * that exists, or a rule that is off without its note. `Command.run` prints its message as the command line's error,
 * not as a logged cause.
 */
export class RuleNotScaffolded extends Schema.TaggedError<
  RuleNotScaffolded,
  {
    readonly brand: unique symbol;
  }
>()('RuleNotScaffolded', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
