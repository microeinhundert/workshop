import { Schema, String } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A tool the CLI runs (the Site's dev server, the seeding, the browser, the encoder) could not do its work; `output`
 * holds what it last printed. `Command.run` prints the failure once to standard error, through its user message.
 */
export class ToolFailed extends Schema.TaggedError<ToolFailed, { readonly brand: unique symbol }>()('ToolFailed', {
  message: Schema.String,
  output: Schema.String,
}) {
  /**
   * What a person reads when a tool failed: the reason, then what the tool printed, when it printed anything.
   */
  override get [CliError.userMessage]() {
    if (String.isEmpty(String.trim(this.output))) {
      return this.message;
    }

    return `${this.message}\n\n${this.output}`;
  }
}
