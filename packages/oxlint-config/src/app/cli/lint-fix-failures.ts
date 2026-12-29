import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The command line named a package the workspace does not have. `Command.run`
 * prints its message as the command line's error, not as a logged cause.
 */
export class PackageNotNamed extends Schema.TaggedError<
  PackageNotNamed,
  {
    readonly brand: unique symbol;
  }
>()('PackageNotNamed', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A fix run that left problems, or whose fixes did not settle, in the packages its message names; the run printed them
 * before it failed. `Command.run` prints its message as the command line's error, not as a logged cause.
 */
export class ProblemsLeft extends Schema.TaggedError<
  ProblemsLeft,
  {
    readonly brand: unique symbol;
  }
>()('ProblemsLeft', {
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
