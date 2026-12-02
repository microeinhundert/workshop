import { Schema } from 'effect';

/**
 * A git command the kit runs to read a working copy could not run, was stopped, ran out of time or refused. Its
 * message names the command, the folder and what git said.
 */
export class GitFailed extends Schema.TaggedError<
  GitFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitFailed', {
  message: Schema.String,
}) {}
