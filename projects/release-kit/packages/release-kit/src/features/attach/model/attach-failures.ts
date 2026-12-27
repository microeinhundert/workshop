import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * `attach` refuses to attach a person's files: the checkout is not the released commit as it was committed, the version
 * waits for no such file, its GitHub Release takes none any more, or what was built is older than the commit. Nothing
 * was attached by the refused step; the command line prints it with its fix.
 */
export class AttachRefused extends Schema.TaggedError<
  AttachRefused,
  {
    readonly brand: unique symbol;
  }
>()('AttachRefused', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for the refusal: its message, then its fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * Every file of the version is attached, but the release workflow that publishes it could not be started. The files
 * stay, and any later run of the workflow publishes the version.
 */
export class PublicationNotStarted extends Schema.TaggedError<
  PublicationNotStarted,
  {
    readonly brand: unique symbol;
  }
>()('PublicationNotStarted', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: what was done and what was not, then the run to start by hand.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
