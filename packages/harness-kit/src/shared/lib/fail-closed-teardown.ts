import { Exit, type Runtime } from 'effect';

/**
 * The exit code with which a hook blocks: Claude Code refuses the tool call, the prompt or the stop and shows the hook's
 * standard error to the agent as the reason.
 */
const BLOCK = 2;

/**
 * Ends the command line's process: 0 on success, and 2 for every other outcome (a failure, a defect, an interruption),
 * because Claude Code lets a tool call run after any exit code other than 0 and 2. The reason is on standard error by
 * then: `Command.run` prints a failure with a user message, and `withFailureReport` writes every other failure and
 * defect there. A subcommand whose run must never block recovers its own failures, down to defects, so it ends with 0.
 */
export const failClosedTeardown: Runtime.Teardown = (exit, onExit) => {
  if (Exit.isSuccess(exit)) {
    onExit(0);

    return;
  }

  onExit(BLOCK);
};
