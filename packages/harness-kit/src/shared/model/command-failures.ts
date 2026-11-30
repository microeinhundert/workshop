import { Runtime, Schema } from 'effect';

/**
 * A subcommand whose exit code says how it ended, as `gate run` and `gate await` do (the command's own code, 124 for a
 * timeout, 75 for a run still going): it carries Effect's `Runtime.errorExitCode` marker, so the command line exits
 * with `exitCode` instead of the 2 every other failure ends in (`failClosedTeardown`), and `Runtime.errorReported`, since
 * the subcommand prints its message itself (`exitWith`), before anything can interrupt it. No hook fails with it.
 */
export class CommandExited extends Schema.TaggedError<
  CommandExited,
  {
    readonly brand: unique symbol;
  }
>()('CommandExited', {
  exitCode: Schema.Int,
  message: Schema.String,
}) {
  /**
   * Whether the runtime should still report the failure: no, the subcommand printed its message.
   */
  override readonly [Runtime.errorReported] = false;

  /**
   * The exit code the command line ends with.
   */
  override get [Runtime.errorExitCode]() {
    return this.exitCode;
  }
}

/**
 * Whether a failure is a `CommandExited`.
 */
export const isCommandExited = Schema.is(CommandExited);
