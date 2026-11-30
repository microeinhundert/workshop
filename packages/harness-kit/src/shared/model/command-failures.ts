import { Runtime, Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A command other than a hook (such as `tracker create`) could not do its work, with the exit code the process ends
 * with: 1 when the remote refused or its answer cannot be trusted, 2 when the command was used wrongly or cannot run on
 * this machine, as the reference harness's scripts exit. It names the code with Effect's `Runtime.errorExitCode`
 * marker, which the command line's teardown reads. `Command.run` prints its message to standard error. A hook never
 * fails with it, so a hook still ends only with 0 or 2.
 */
export class CommandFailed extends Schema.TaggedError<
  CommandFailed,
  {
    readonly brand: unique symbol;
  }
>()('CommandFailed', {
  exitCode: Schema.Literals([1, 2]),
  message: Schema.String,
}) {
  /**
   * What the command line prints for the failure: its message.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }

  /**
   * The exit code the process ends with for the failure.
   */
  override get [Runtime.errorExitCode]() {
    return this.exitCode;
  }
}

/**
 * A command other than a hook ended with an exit code of its own, as `gate run` and `gate await` do (the command's own
 * code, 124 for a timeout, 75 for a run still going): it names the code with Effect's `Runtime.errorExitCode` marker,
 * as `CommandFailed` does, and carries `Runtime.errorReported`, since the command prints its message itself
 * (`exitWith`) before anything can interrupt it, where `Command.run`'s printing of a `CommandFailed` could be
 * interrupted by a stop signal and lose the code. A hook never fails with it.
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
   * Whether the runtime should still report the failure: no, the command printed its message.
   */
  override readonly [Runtime.errorReported] = false;

  /**
   * The exit code the process ends with.
   */
  override get [Runtime.errorExitCode]() {
    return this.exitCode;
  }
}
