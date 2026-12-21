import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A refusal a command reports to the person who ran it.
 */
export class Refused extends Schema.TaggedError<
  Refused,
  {
    readonly brand: unique symbol;
  }
>()('Refused', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
