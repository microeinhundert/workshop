import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A file of the voice could not be had, or is another one than the Launcher pins. The message says which and why.
 */
export class VoiceNotFetched extends Schema.TaggedError<
  VoiceNotFetched,
  {
    readonly brand: unique symbol;
  }
>()('VoiceNotFetched', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
