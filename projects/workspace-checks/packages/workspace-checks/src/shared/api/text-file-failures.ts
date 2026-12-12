import { Schema } from 'effect';

/**
 * `git ls-files` (the tracked files, or the untracked ones git does not ignore) exited with a code other than 0: the
 * folder is not inside a git repository, or git could not read its index. It carries what git wrote to its standard
 * error.
 */
export class TextFilesUnlisted extends Schema.TaggedError<
  TextFilesUnlisted,
  {
    readonly brand: unique symbol;
  }
>()('TextFilesUnlisted', {
  exitCode: Schema.Int,
  message: Schema.String,
  stderr: Schema.String,
}) {}
