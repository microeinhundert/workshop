import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A picture of a sitting was taken before the stage had all that was sent for it, so it may show less than was asked.
 */
export class SittingLate extends Schema.TaggedError<
  SittingLate,
  {
    readonly brand: unique symbol;
  }
>()('SittingLate', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the picture.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A capture sends the stage requests its frame could not show: together with
 * a flag whose frame they would not reach in time, or in the Opening, which plays without them.
 */
export class CaptureRequestsRefused extends Schema.TaggedError<
  CaptureRequestsRefused,
  {
    readonly brand: unique symbol;
  }
>()('CaptureRequestsRefused', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flag to leave out.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
