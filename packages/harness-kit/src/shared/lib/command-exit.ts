import { Cause, Console, Context, Effect, Runtime } from 'effect';

import { CommandExited } from '#src/shared/model/command-failures.ts';

/**
 * Ends a subcommand with the given exit code: prints the message to standard error, then fails with `CommandExited`,
 * which the command line exits with. The message is printed here, where the subcommand runs, rather than by
 * `Command.run`, whose printing a stop signal could interrupt and so lose the exit code.
 */
export const exitWith = Effect.fn('exitWith')(function* (exitCode: number, message: string) {
  yield* Console.error(message);

  return yield* CommandExited.make({
    exitCode,
    message,
  });
});

/**
 * Ends a subcommand that was interrupted (a `SIGINT` or `SIGTERM` to the program) with the given exit code: an
 * interruption annotated with Effect's `Runtime.InterruptExitCode`, since the interruption the signal started replaces
 * any failure once the subcommand's uninterruptible region ends.
 */
export const interruptWith = (exitCode: number) => {
  return Effect.failCause(Cause.annotate(Cause.interrupt(), Context.make(Runtime.InterruptExitCode, exitCode)));
};
