import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A command cannot do what it was asked for. The message says why, and what to do.
 */
export class CommandRefused extends Schema.TaggedError<
  CommandRefused,
  {
    readonly brand: unique symbol;
  }
>()('CommandRefused', {
  cause: Schema.optionalKey(ServerOnlyCause),
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
