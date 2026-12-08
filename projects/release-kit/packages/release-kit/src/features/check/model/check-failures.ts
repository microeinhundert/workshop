import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The repository-wide pull request check found problems: what makes the shared `.changeset/` ambiguous across the
 * repository's Projects, and each target whose feeding workspaces changed with no changeset covering it. Its message
 * names each problem; the command line prints it with its fix.
 */
export class CheckFailed extends Schema.TaggedError<
  CheckFailed,
  {
    readonly brand: unique symbol;
  }
>()('CheckFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for the failed check: its message, then its fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
