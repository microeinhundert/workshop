import { Inspectable, pipe, Predicate, Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

import { DiagnosticSchema } from './lint-diagnostic.ts';

/**
 * A lint run printed no usable report: the tool could not start, stopped early, printed something that does not decode
 * or reported a file it could not parse. The message carries what went wrong, which the failure's report shows. The
 * data of the failure sits in typed fields: `exitCode` is the code the tool ended with, `diagnostics` the diagnostics
 * of the report that no rule raised, and `cause` only the error the failure wraps (the decoding error of the report,
 * or the error of the spawn). The command line prints the message as its error, followed by what the wrapped error
 * says, so the reason (a spawn's `ENOENT`, a decoding issue) is not lost.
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
   * The exit code a script ends with (`lint:fix`, `lint:rule`): 2, so that a lint that could not run is told from one
   * that found problems, which ends with 1.
   */
  override readonly [Runtime.errorExitCode] = 2;

  /**
   * What the command line prints for the failure: its message, and after it what the wrapped error says, if it wraps
   * one (an error's message, any other value as `Inspectable.toStringUnknown` renders it).
   */
  override get [CliError.userMessage]() {
    const { cause } = this;

    if (Predicate.isUndefined(cause)) {
      return this.message;
    }

    const detail = Predicate.isError(cause) ? cause.message : Inspectable.toStringUnknown(cause);

    return `${this.message}: ${detail}`;
  }
}
