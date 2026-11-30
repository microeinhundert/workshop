import { Array, Cause, Context, Exit, Function, Number, Option, pipe, Runtime } from 'effect';

import { isCommandExited } from '#src/shared/model/command-failures.ts';

/**
 * The exit code with which a hook blocks: Claude Code refuses the tool call, the prompt or the stop and shows the hook's
 * standard error to the agent as the reason.
 */
const BLOCK = 2;

/**
 * The exit code an interruption names with Effect's `Runtime.InterruptExitCode` annotation, the largest when several
 * do; none when none does.
 */
const interruptExitCode = (cause: Cause.Cause<unknown>) => {
  const codes = Array.getSomes(
    Array.map(cause.reasons, (reason) => {
      return Option.fromUndefinedOr(Context.getOrUndefined(Cause.reasonAnnotations(reason), Runtime.InterruptExitCode));
    }),
  );

  return pipe(codes, Option.liftPredicate(Array.isArrayNonEmpty), Option.map(Array.max(Number.Order)));
};

/**
 * The exit code a failure or an interruption names itself: a `CommandExited`, through Effect's `Runtime.errorExitCode`
 * marker it carries, or an interruption annotated with `Runtime.InterruptExitCode` (a stopped `gate run`). Other
 * failures that carry the marker, such as the command line's own usage errors, still end in 2.
 */
const namedExitCode = (cause: Cause.Cause<unknown>) => {
  if (Cause.hasInterruptsOnly(cause)) {
    return interruptExitCode(cause);
  }

  return Option.map(Option.filter(Cause.findErrorOption(cause), isCommandExited), Runtime.getErrorExitCode);
};

/**
 * Ends the command line's process: 0 on success, and 2 for every other outcome (a failure, a defect, an interruption),
 * because Claude Code lets a tool call run after any exit code other than 0 and 2. The reason is on standard error by
 * then: `Command.run` prints a failure with a user message, and `withFailureReport` writes every other failure and
 * defect there. A subcommand whose run must never block recovers its own failures, down to defects, so it ends with 0.
 * Only a subcommand that is no hook names another code (`gates resolve`, `gate run`, `gate await`, through `exitWith`
 * and `interruptWith`), and ends with it.
 */
export const failClosedTeardown: Runtime.Teardown = (exit, onExit) => {
  if (Exit.isSuccess(exit)) {
    onExit(0);

    return;
  }

  onExit(Option.getOrElse(namedExitCode(exit.cause), Function.constant(BLOCK)));
};
