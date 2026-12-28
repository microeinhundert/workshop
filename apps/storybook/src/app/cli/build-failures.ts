import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * Storybook ended its build with another exit code than 0, having said why on standard error, or was ended by a signal.
 */
export class StorybookNotBuilt extends Schema.TaggedError<
  StorybookNotBuilt,
  {
    readonly brand: unique symbol;
  }
>()('StorybookNotBuilt', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the build stops.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
