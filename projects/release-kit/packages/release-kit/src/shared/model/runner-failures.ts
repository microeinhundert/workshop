import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A job output or the job summary could not be written to the file the runner named.
 */
export class RunnerWriteFailed extends Schema.TaggedError<
  RunnerWriteFailed,
  {
    readonly brand: unique symbol;
  }
>()('RunnerWriteFailed', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
