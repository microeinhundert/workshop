import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A release file that is not fit to be attached: something it is made of is missing, empty, of the wrong kind or
 * unreadable, a link in it leads out of its archive, or it is too large for GitHub. Actionable: nothing was attached.
 */
export class ReleaseFileRefused extends Schema.TaggedError<
  ReleaseFileRefused,
  {
    readonly brand: unique symbol;
  }
>()('ReleaseFileRefused', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: what is wrong with the file, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
