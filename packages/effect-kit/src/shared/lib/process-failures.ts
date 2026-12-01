import { Schema } from 'effect';

/**
 * A process that was started and read to the end of its output, but ended with no exit code: a signal killed it. It names
 * the signal (`SIGKILL`) and keeps what the process wrote and the platform's error as its cause, for the report of whoever
 * ran it.
 */
export class ProcessSignalled extends Schema.TaggedError<
  ProcessSignalled,
  {
    readonly brand: unique symbol;
  }
>()('ProcessSignalled', {
  cause: Schema.Defect(),
  message: Schema.String,
  signal: Schema.String,
  stderr: Schema.String,
  stdout: Schema.String,
}) {}
