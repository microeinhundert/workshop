import { Effect, Schema, String } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The checkout could not be prepared: it is no checkout of the `projects/studio/apps/site/` subtree, a dependency names no workspace
 * package, a manifest is unreadable, or a tool failed; `output` holds what the tool printed. `Command.run` prints the
 * failure once to standard error, through its user message.
 */
export class PreparationFailed extends Schema.TaggedError<
  PreparationFailed,
  {
    readonly brand: unique symbol;
  }
>()('PreparationFailed', {
  message: Schema.String,
  output: Schema.String,
}) {
  /**
   * What a person reads when the preparation failed: the reason, then what the tool printed, when it printed anything.
   */
  override get [CliError.userMessage]() {
    if (String.isEmpty(String.trim(this.output))) {
      return this.message;
    }

    return `${this.message}\n\n${this.output}`;
  }
}

/**
 * The failure with the given message and no tool output.
 */
export const preparationFailed = (message: string) => {
  return PreparationFailed.make({
    message,
    output: '',
  });
};

/**
 * A platform or decoding failure the preparation cannot recover from, as a failure a person reads once instead of a
 * raw cause.
 */
export const failedWith = (step: string) => {
  return (cause: { readonly message: string }) => {
    return Effect.fail(preparationFailed(`${step}: ${cause.message}`));
  };
};
