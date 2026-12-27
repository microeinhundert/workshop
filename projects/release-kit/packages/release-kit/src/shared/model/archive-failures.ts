import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * Writing an archive failed: no `tar` to write it with, a full disk, or a `tar` that failed or was stopped.
 */
export class ArchiveFailed extends Schema.TaggedError<
  ArchiveFailed,
  {
    readonly brand: unique symbol;
  }
>()('ArchiveFailed', {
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
