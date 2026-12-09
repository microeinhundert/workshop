import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * Building, packing or unpacking a Pages site failed: its build task, `tar`, or the folder the build was to write.
 */
export class SiteCommandFailed extends Schema.TaggedError<
  SiteCommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('SiteCommandFailed', {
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
