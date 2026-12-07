import { pipe, Schema } from 'effect';
import { CliError } from 'effect/cli';

import { DiagnosticSchema } from './lint-diagnostic.ts';

/**
 * A lint run printed no usable report: the tool could not start, stopped early, printed something that does not decode
 * or reported a file it could not parse. The message carries what went wrong, which the failure's report shows. The
 * data of the failure sits in typed fields: `exitCode` is the code the tool ended with, `diagnostics` the diagnostics
 * of the report that no rule raised, and `cause` only the error the failure wraps (the decoding error of the report,
 * or the error of the spawn). A failure that wraps no error prints its message as the command line's error; one that
 * wraps an error gives no such message, so `runMain` logs it whole, the wrapped error included.
 */
export class LintRunFailed extends Schema.TaggedError<
  LintRunFailed,
  {
    readonly brand: unique symbol;
  }
>()('LintRunFailed', {
  cause: Schema.optionalKey(Schema.Defect()),
  diagnostics: pipe(DiagnosticSchema, Schema.Array, Schema.optionalKey),
  exitCode: Schema.optionalKey(Schema.Int),
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failure: its message, when the failure wraps no error. Undefined when it does,
   * since the message alone would hide the wrapped error (a spawn's `ENOENT`, a decoding issue), which `runMain` reports.
   */
  override get [CliError.userMessage]() {
    return this.cause === undefined ? this.message : undefined;
  }
}
