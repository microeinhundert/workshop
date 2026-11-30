import { Schema } from 'effect';

/**
 * A lint run printed no usable report: the tool could not start, stopped early, printed something that does not decode
 * or reported a file it could not parse. The message carries what went wrong, which the failure's report shows, and
 * `cause` what the failure came from: the error of the tool or of the decoding, the diagnostics without a rule of the
 * report, or the exit code.
 */
export class LintRunFailed extends Schema.TaggedError<
  LintRunFailed,
  {
    readonly brand: unique symbol;
  }
>()('LintRunFailed', {
  cause: Schema.Defect(),
  message: Schema.String,
}) {}
