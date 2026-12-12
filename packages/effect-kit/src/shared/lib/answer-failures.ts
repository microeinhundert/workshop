// @node-only: ends a command line's process with its exit code, which a browser has none of.

import { Runtime, Schema } from 'effect';

/**
 * The command line ended as a success without a command's verdict: a built-in flag of `effect/cli` (`--help`,
 * `--version`, `--completions`, a declined `--wizard`) ends the program before any command runs. Exit code 0 is for a
 * printed "passed", so the process ends with 2.
 */
export class NoVerdict extends Schema.TaggedError<
  NoVerdict,
  {
    readonly brand: unique symbol;
  }
>()('NoVerdict', {
  message: Schema.String,
}) {
  /**
   * The exit code of a run without a verdict.
   */
  override readonly [Runtime.errorExitCode] = 2;

  /**
   * Whether the runtime should still report the failure: no, the run printed its message on standard error.
   */
  override readonly [Runtime.errorReported] = false;
}
