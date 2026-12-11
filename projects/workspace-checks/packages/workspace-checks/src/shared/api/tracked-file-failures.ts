import { Schema } from 'effect';

/**
 * `git ls-files` exited with a code other than 0: the folder is not inside a git repository, or git could not read its
 * index. It carries what git wrote to its standard error.
 */
export class TrackedFilesUnlisted extends Schema.TaggedError<
  TrackedFilesUnlisted,
  {
    readonly brand: unique symbol;
  }
>()('TrackedFilesUnlisted', {
  exitCode: Schema.Int,
  message: Schema.String,
  stderr: Schema.String,
}) {}
