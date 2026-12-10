import { Array, Cause, Context, Exit, Function, Number, Option, pipe, Predicate, Runtime } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The exit code with which a hook blocks: Claude Code refuses the tool call, the prompt or the stop and shows the
 * hook's standard error to the agent as the reason.
 */
const BLOCK = 2;

/**
 * Whether a failure names the exit code its process ends with, through Effect's `Runtime.errorExitCode` marker.
 */
const hasExitCode = Predicate.hasProperty(Runtime.errorExitCode);

/**
 * Whether a failure names its own exit code: it has the marker and is not one of the command line's usage errors, whose
 * marker says 1 (or 0 for a help request), which Claude Code would read as "let the call through".
 */
const namesExitCode = Predicate.and(hasExitCode, Predicate.not(CliError.isCliError));

/**
 * The exit code an interruption names with Effect's `Runtime.InterruptExitCode` annotation, the largest when several
 * do, as a stopped `gate run` ends (`interruptWith`); {@link BLOCK} when none does.
 */
const interruptExitCode = (cause: Cause.Cause<unknown>) => {
  const codes = Array.getSomes(
    Array.map(cause.reasons, (reason) => {
      return Option.fromUndefinedOr(Context.getOrUndefined(Cause.reasonAnnotations(reason), Runtime.InterruptExitCode));
    }),
  );

  return pipe(codes, Option.liftPredicate(Array.isArrayNonEmpty), Option.map(Array.max(Number.Order)), Option.getOrElse(Function.constant(BLOCK)));
};

/**
 * The exit code of a failed outcome: the one its failure names with the `Runtime.errorExitCode` marker, such as a
 * command's `CommandFailed` or `CommandExited`, or its interruption with the `Runtime.InterruptExitCode` annotation,
 * else {@link BLOCK}; a usage error of the command line blocks whatever its marker says.
 */
const failureExitCode = (cause: Cause.Cause<unknown>): number => {
  if (Cause.hasInterruptsOnly(cause)) {
    return interruptExitCode(cause);
  }

  const failure = Cause.squash(cause);

  if (namesExitCode(failure)) {
    return Runtime.getErrorExitCode(failure);
  }

  return BLOCK;
};

/**
 * Ends the command line's process: 0 on success, and 2 for every other outcome (a failure, a defect, an interruption),
 * because Claude Code lets a tool call run after any exit code other than 0 and 2. The reason is on standard error by
 * then: `Command.run` prints a failure with a user message, and `withFailureReport` writes every other failure and
 * defect there. A subcommand whose run must never block recovers its own failures, down to defects, so it ends with 0.
 * The one exception is a failure that names its exit code with Effect's `Runtime.errorExitCode` marker, which only a
 * command that is not a hook raises (`tracker`'s `CommandFailed`, 1 when the remote refused, as the scripts it replaces
 * exit; `gate`'s `CommandExited`), or an interruption annotated with `Runtime.InterruptExitCode` (a stopped
 * `gate run`).
 */
export const failClosedTeardown: Runtime.Teardown = (exit, onExit) => {
  if (Exit.isSuccess(exit)) {
    onExit(0);

    return;
  }

  onExit(failureExitCode(exit.cause));
};
