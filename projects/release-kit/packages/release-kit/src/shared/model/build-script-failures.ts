import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A script of a workspace's manifest that builds a release file failed, or did not finish. Actionable: nothing was
 * released.
 */
export class BuildScriptFailed extends Schema.TaggedError<
  BuildScriptFailed,
  {
    readonly brand: unique symbol;
  }
>()('BuildScriptFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: what the script said, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
