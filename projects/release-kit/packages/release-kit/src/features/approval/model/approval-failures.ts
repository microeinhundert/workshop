import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * `approve` or `reject` refuses a version: the reference names no version of an npm target with a release lane, the
 * version is not staged on npm, its staging is not recorded as a Deployment, or it is already published, which no
 * rejection undoes; or it is a version of a `files` target, which nobody approves, or which is already released. Its
 * message names the version; the command line prints it with its fix.
 */
export class ApprovalRefused extends Schema.TaggedError<
  ApprovalRefused,
  {
    readonly brand: unique symbol;
  }
>()('ApprovalRefused', {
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
