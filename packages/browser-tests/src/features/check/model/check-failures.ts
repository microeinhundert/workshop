import { Runtime, Schema } from 'effect';

/**
 * Playwright ended a run of `check` with another exit code than 0: a check failed, or the run could not start (the
 * start command or the browser failed). Playwright printed why above; the process ends with Playwright's own code
 * (Effect's `Runtime.errorExitCode` marker), and the runtime does not print the failure again
 * (`Runtime.errorReported`).
 */
export class ChecksFailed extends Schema.TaggedError<
  ChecksFailed,
  {
    readonly brand: unique symbol;
  }
>()('ChecksFailed', {
  exitCode: Schema.Int,
  message: Schema.String,
}) {
  /**
   * Whether the runtime should still report the failure: no, Playwright printed its report.
   */
  override readonly [Runtime.errorReported] = false;

  /**
   * The exit code the process ends with: Playwright's own.
   */
  override get [Runtime.errorExitCode]() {
    return this.exitCode;
  }
}
