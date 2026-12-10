import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A command refused: its report, which it printed on standard output, names every reason. The process ends with 1, and
 * the runtime does not print the failure again.
 */
export class GateRefused extends Schema.TaggedError<
  GateRefused,
  {
    readonly brand: unique symbol;
  }
>()('GateRefused', {
  message: Schema.String,
}) {
  /**
   * The exit code of a refusal.
   */
  override readonly [Runtime.errorExitCode] = 1;

  /**
   * Whether the runtime should still report the failure: no, the command printed its report.
   */
  override readonly [Runtime.errorReported] = false;
}

/**
 * GitHub could not be read: `gh` is missing, signed out or refused the call, or its answer is not the shape the
 * commands expect. The process ends with 2, distinct from a refusal, so that a job tells an unanswered question from
 * a "no".
 */
export class GitHubFailed extends Schema.TaggedError<
  GitHubFailed,
  {
    readonly brand: unique symbol;
  }
>()('GitHubFailed', {
  message: Schema.String,
}) {
  /**
   * The exit code of a GitHub failure.
   */
  override readonly [Runtime.errorExitCode] = 2;

  /**
   * What the command line prints for the failure, on standard error: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
