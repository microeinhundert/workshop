import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A screenshot could not be read: the file is no picture.
 */
export class ScreenshotUnreadable extends Schema.TaggedError<
  ScreenshotUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ScreenshotUnreadable', {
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
