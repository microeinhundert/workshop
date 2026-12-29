import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A capture places a camera by hand with half of what it needs: a place without the target it looks at, or a target or
 * focal length without the place, which the stage would pass over in silence.
 */
export class CameraUnplaced extends Schema.TaggedError<
  CameraUnplaced,
  {
    readonly brand: unique symbol;
  }
>()('CameraUnplaced', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the flag missing.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A capture sets one console variable more than once, by `--set` twice or by
 * `--set` and the flag that sets it, of which only one value would reach the run.
 */
export class CaptureSettingRepeated extends Schema.TaggedError<
  CaptureSettingRepeated,
  {
    readonly brand: unique symbol;
  }
>()('CaptureSettingRepeated', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names each variable set more than once.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
