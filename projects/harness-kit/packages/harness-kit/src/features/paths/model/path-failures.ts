import { Schema } from 'effect';

/**
 * git could not tell whether a repository knows a file name: it could not be run, did not answer in time, or failed
 * inside a repository. Its message names the command and why. A Policy that needs the answer fails by its fail mode.
 */
export class GitLookupFailed extends Schema.TaggedError<
  GitLookupFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitLookupFailed', {
  message: Schema.String,
}) {}

/**
 * An `allowed-paths` file of globs holds a line that is not a glob: the file, and the problem with the line. The
 * Policy fails with it, so its fail mode answers the call.
 */
export class AllowedPathsListInvalid extends Schema.TaggedError<
  AllowedPathsListInvalid,
  {
    readonly brand: unique symbol;
  }
>()('AllowedPathsListInvalid', {
  file: Schema.String,
  message: Schema.String,
}) {}
