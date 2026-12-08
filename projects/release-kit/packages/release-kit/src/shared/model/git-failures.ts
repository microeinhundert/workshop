import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A git command could not reach the remote now: the network or a server error. Transient: the live layer retries it
 * on a bounded schedule, and once the tries are spent it fails as `GitCommandFailed`.
 */
export class GitUnavailable extends Schema.TaggedError<
  GitUnavailable,
  {
    readonly brand: unique symbol;
  }
>()('GitUnavailable', {
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints, should it ever pass the retries: what failed.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A git command on the checkout failed, such as reading the commit it is on.
 */
export class GitCommandFailed extends Schema.TaggedError<
  GitCommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitCommandFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints: what failed, then the fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
