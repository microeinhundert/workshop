import type { RuleMatchers } from '#src/features/config/lib/built-in-constructor.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';

/**
 * The calls a session-start check of the worktree runs for: the session start, and the first tool call of an agent in a
 * linked worktree, which gets no session start of its own (`worktreeFirstCallRule`). Only Bash and the editing tools,
 * whose calls the kit's hook screens anyway, so the check adds no hook to any other tool's calls. Claude Code's
 * `SubagentStart` does not serve, since its input documents no working directory of the subagent's own.
 */
export const WORKTREE_CHECK_MATCHERS: RuleMatchers = {
  events: ['SessionStart', 'PreToolUse'],
  tools: ['Bash', ...EDITING_TOOLS],
};
