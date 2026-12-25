import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The failure of a command that printed its own report, which declares that the runtime must not print it again.
 */
export class PrintedItself extends Schema.TaggedError<
  PrintedItself,
  {
    readonly brand: unique symbol;
  }
>()('PrintedItself', {
  message: Schema.String,
}) {
  override readonly [Runtime.errorReported] = false;
}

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
