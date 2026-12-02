import { Runtime, Schema } from 'effect';

/**
 * A release was asked for with a tag that names no version or another version than the package manifest's `version`,
 * the one source of the version. The check prints its message itself, so the release workflow's log shows what to do
 * rather than a cause with its stack, and the process still ends with 1.
 */
export class ReleaseTagMismatch extends Schema.TaggedError<
  ReleaseTagMismatch,
  {
    readonly brand: unique symbol;
  }
>()('ReleaseTagMismatch', {
  message: Schema.String,
}) {
  /**
   * Whether the runtime should still report the failure: no, the check printed its message.
   */
  override readonly [Runtime.errorReported] = false;
}
