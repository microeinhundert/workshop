import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The stage's Unreal project was not found in the folder the command
 * line runs in: it is not there, or the folder cannot be read.
 */
export class StageProjectMissing extends Schema.TaggedError<
  StageProjectMissing,
  {
    readonly brand: unique symbol;
  }
>()('StageProjectMissing', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and the fix or the reason.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
