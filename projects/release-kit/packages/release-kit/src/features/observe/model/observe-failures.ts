import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A versioned target's manifest has no `version`, so there is no release to observe.
 */
export class TargetUnversioned extends Schema.TaggedError<
  TargetUnversioned,
  {
    readonly brand: unique symbol;
  }
>()('TargetUnversioned', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: the target, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
