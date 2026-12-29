import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The folder the command line runs in does not hold the stage's Unreal project.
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
   * What a person reads when the command stops: the message, which names the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
