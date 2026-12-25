import { ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A git command that ran to an exit code the caller did not accept, or to 0 with an output that is no answer: it names
 * the exit code and what git wrote to standard error.
 */
export class GitRefused extends Schema.TaggedError<
  GitRefused,
  {
    readonly brand: unique symbol;
  }
>()('GitRefused', {
  exitCode: Schema.Finite,
  message: Schema.String,
  stderr: Schema.String,
}) {}

/**
 * A git command that gave no answer the caller can use, and why: git could not be started (`ProcessNotStarted`), was
 * lost after it started (`ProcessLost`), was ended by a signal (`ProcessSignalled`), had not ended at its deadline
 * (`ProcessTimedOut`), or ended with an exit code or an output that was no answer (`GitRefused`). The message names the
 * command, the folder and the reason; a caller that words its own failure matches the `reason`.
 */
export class GitFailed extends Schema.TaggedError<
  GitFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitFailed', {
  args: Schema.Array(Schema.String),
  folder: Schema.String,
  message: Schema.String,
  reason: Schema.Union([ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut, GitRefused]),
}) {}
