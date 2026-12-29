// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { withFixLine } from '@microeinhundert/kit-foundation';
import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The exit code of a run that found the repository does not match its baseline: new Violations, stale baseline
 * entries or a stale baseline. Every other failure (a usage error, a configuration failure, a file that cannot be read,
 * a failing git call, a defect) ends with 2, so a broken setup never reads as Violations.
 */
const VIOLATIONS_EXIT_CODE = 1;

/**
 * The repository does not match its baseline: `check` found new Violations, stale entries or a baseline in another
 * order than `baseline sync` writes, or `baseline check` found the baseline stale. Its message names each with its fix;
 * the command line prints it to standard error and ends with 1.
 */
export class ChecksFailed extends Schema.TaggedError<
  ChecksFailed,
  {
    readonly brand: unique symbol;
  }
>()('ChecksFailed', {
  message: Schema.String,
}) {
  /**
   * The exit code the command line ends with.
   */
  override readonly [Runtime.errorExitCode] = VIOLATIONS_EXIT_CODE;

  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A command could not check the repository: its configuration cannot be used, `--check`
 * names an id no entry has, a file cannot be read, git or a Check failed. The command
 * line prints its message and its `Fix:` line to standard error and ends with 2.
 */
export class CommandFailed extends Schema.TaggedError<
  CommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('CommandFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for the failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
