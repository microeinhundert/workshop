import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The exit code of a refused subject, `EX_DATAERR` of `sysexits.h`: not 1, with which Node.js also ends when it cannot
 * load a module, so that the commit hook tells a refusal from a check that could not run.
 */
const REFUSED_EXIT_CODE = 65;

/**
 * A subject does not follow Conventional Commits. Its message names what
 * is wrong, the types and scopes the repository allows and an example.
 */
export class SubjectRefused extends Schema.TaggedError<
  SubjectRefused,
  {
    readonly brand: unique symbol;
  }
>()('SubjectRefused', {
  message: Schema.NonEmptyString,
}) {
  /**
   * The exit code the command line ends with.
   */
  override readonly [Runtime.errorExitCode] = REFUSED_EXIT_CODE;

  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
