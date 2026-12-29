import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A project's docs profile names a package that no workspace of the repository is, or one whose manifest has no
 * version, so the release its docs cover cannot be read.
 */
export class DocumentedPackageMissing extends Schema.TaggedError<
  DocumentedPackageMissing,
  {
    readonly brand: unique symbol;
  }
>()('DocumentedPackageMissing', {
  message: Schema.String,
}) {
  /**
   * What a person reads when a build stops: the message, which names the package and what to correct.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
