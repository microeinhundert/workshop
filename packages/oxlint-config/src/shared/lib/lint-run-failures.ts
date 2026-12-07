import { pipe, Schema } from 'effect';
import { CliError } from 'effect/cli';

import { DiagnosticSchema } from './lint-diagnostic.ts';

/**
 * A lint run printed no usable report: the tool could not start, stopped early, printed something that does not decode
 * or reported a file it could not parse. The message carries what went wrong, which the failure's report shows. The
 * data of the failure sits in typed fields: `exitCode` is the code the tool ended with, `diagnostics` the diagnostics
 * of the report that no rule raised, and `cause` only the error the failure wraps (the decoding error of the report,
 * or the error of the spawn). `Command.run` prints its message as the command line's error, not as a logged cause.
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
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
