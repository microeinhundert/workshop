import { Schema } from 'effect';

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
}) {}
