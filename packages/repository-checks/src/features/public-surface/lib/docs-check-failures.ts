import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The public surface of a project changed and its docs did not. The message
 * names each such project, its docs and the modules that changed.
 */
export class DocsBehind extends Schema.TaggedError<
  DocsBehind,
  {
    readonly brand: unique symbol;
  }
>()('DocsBehind', {
  message: Schema.NonEmptyString,
}) {
  /**
   * The exit code of the answer that docs are behind.
   */
  override readonly [Runtime.errorExitCode] = 1;

  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The branch shares no commit with the base its change is asked for since, so there is no change to check.
 */
export class NoCommonCommit extends Schema.TaggedError<
  NoCommonCommit,
  {
    readonly brand: unique symbol;
  }
>()('NoCommonCommit', {
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
