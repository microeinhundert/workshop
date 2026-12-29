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
 * A capture sends requests to the stage together with a flag whose frame the requests could not reach in time.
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
