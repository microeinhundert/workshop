import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A git command on the checkout failed, such as reading the commit it is on.
 */
export class GitCommandFailed extends Schema.TaggedError<
  GitCommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitCommandFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: what failed, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
