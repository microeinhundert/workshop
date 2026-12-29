import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A picture could not be decoded: its file begins as a PNG and is none, or is cut off.
 */
export class PictureUnreadable extends Schema.TaggedError<
  PictureUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('PictureUnreadable', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and the reason.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
