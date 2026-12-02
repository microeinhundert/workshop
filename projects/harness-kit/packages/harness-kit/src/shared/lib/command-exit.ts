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
 * interruption annotated with Effect's `Runtime.InterruptExitCode`. The program ends with the signal's own
 * interruption too, unannotated, and a failure raised instead would not reach the teardown, since the pending
 * interruption ends the program as interrupted once the subcommand's uninterruptible region is left; so the cause
 * holds both interruptions and `failClosedTeardown` takes the largest annotated code. `Fiber.interruptAs` with the
 * annotation does not fit: it waits for the fiber it interrupts to end, here the subcommand's own.
 */
export const interruptWith = (exitCode: number) => {
  return Effect.failCause(Cause.annotate(Cause.interrupt(), Context.make(Runtime.InterruptExitCode, exitCode)));
};
