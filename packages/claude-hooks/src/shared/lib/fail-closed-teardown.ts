import { Exit, type Runtime } from 'effect';

/**
 * The exit code with which a PreToolUse hook blocks the tool call; Claude Code shows the hook's standard error to the
 * agent as the reason.
 */
const BLOCK = 2;

/**
 * Ends a hook's process: for a guard, exit code 0 lets the tool call run, and every other outcome (a refusal, a
 * defect, an interruption) blocks it, because Claude Code would let the call run after any exit code other than 2.
 * A hook that guards nothing, such as `codegraph-session-start`, recovers from a failed sync and ends with 0; the
 * session-start hooks end with 2 when their input or the checkout of the session cannot be read, and on a defect.
 */
export const failClosedTeardown: Runtime.Teardown = (exit, onExit) => {
  if (Exit.isSuccess(exit)) {
    onExit(0);

    return;
  }

  onExit(BLOCK);
};
