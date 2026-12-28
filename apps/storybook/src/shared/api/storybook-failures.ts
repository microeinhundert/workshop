import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A Storybook at work did not come up, or ended by itself while it was needed.
 */
export class StorybookLost extends Schema.TaggedError<
  StorybookLost,
  {
    readonly brand: unique symbol;
  }
>()('StorybookLost', {
  message: Schema.String,
}) {
  /**
   * What a person reads when it is not there.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
