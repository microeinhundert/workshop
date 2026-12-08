import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * release-kit cannot tell which GitHub repository it releases from: `GITHUB_REPOSITORY` is not set or names no
 * `owner/name`.
 */
export class RepositoryUnknown extends Schema.TaggedError<
  RepositoryUnknown,
  {
    readonly brand: unique symbol;
  }
>()('RepositoryUnknown', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
