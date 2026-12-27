import { Runtime, Schema } from 'effect';

/**
 * The lint of a package ended with another exit code than 0: Oxlint reported problems, which it printed above, or
 * could not run. The process ends with the same code (Effect's `Runtime.errorExitCode` marker), and the runtime does
 * not print the failure again (`Runtime.errorReported`), since the lint printed its summary line itself.
 */
export class LintReported extends Schema.TaggedError<
  LintReported,
  {
    readonly brand: unique symbol;
  }
>()('LintReported', {
  exitCode: Schema.Int,
  message: Schema.String,
}) {
  /**
   * Whether the runtime should still report the failure: no, the lint printed its summary line.
   */
  override readonly [Runtime.errorReported] = false;

  /**
   * The exit code the process ends with: Oxlint's own.
   */
  override get [Runtime.errorExitCode]() {
    return this.exitCode;
  }
}
