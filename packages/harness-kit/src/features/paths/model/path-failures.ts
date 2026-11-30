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
