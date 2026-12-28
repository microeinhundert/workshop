import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The branch does not come from the revision its change is asked for since.
 */
export class NoCommonCommit extends Schema.TaggedError<
  NoCommonCommit,
  {
    readonly brand: unique symbol;
  }
>()('NoCommonCommit', {
  message: Schema.String,
}) {
  /**
   * What a person reads when there is no change to review.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
