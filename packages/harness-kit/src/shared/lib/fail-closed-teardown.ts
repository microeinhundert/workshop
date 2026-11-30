import { Cause, Exit, Function, Option, type Runtime, Schema } from 'effect';

import { CommandFailed } from '#src/shared/model/command-failures.ts';

/**
 * The exit code with which a hook blocks: Claude Code refuses the tool call, the prompt or the stop and shows the hook's
 * standard error to the agent as the reason.
 */
const BLOCK = 2;

/**
 * Whether a failure is a command's own, which names its exit code.
 */
const isCommandFailed = Schema.is(CommandFailed);

/**
 * The exit code of a failed outcome: the one a command's own failure names, else {@link BLOCK}.
 */
const failureExitCode = (cause: Cause.Cause<unknown>) => {
  return cause.pipe(
    Cause.findErrorOption,
    Option.filter(isCommandFailed),
    Option.match({
      onNone: Function.constant(BLOCK),
      onSome: (failure) => {
        return failure.exitCode;
      },
    }),
  );
};

/**
 * Ends the command line's process: 0 on success, and 2 for every other outcome (a failure, a defect, an interruption),
 * because Claude Code lets a tool call run after any exit code other than 0 and 2. The reason is on standard error by
 * then: `Command.run` prints a failure with a user message, and `withFailureReport` writes every other failure and
 * defect there. A subcommand whose run must never block recovers its own failures, down to defects, so it ends with 0.
 * The one exception is a command that is not a hook (`tracker`): its `CommandFailed` names its own exit code, 1 when the
 * remote refused, as the scripts it replaces exit.
 */
export const failClosedTeardown: Runtime.Teardown = (exit, onExit) => {
  if (Exit.isSuccess(exit)) {
    onExit(0);

    return;
  }

  onExit(failureExitCode(exit.cause));
};
