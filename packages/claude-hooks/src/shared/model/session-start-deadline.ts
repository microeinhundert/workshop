import { Duration } from 'effect';

/**
 * How long one `SessionStart` command may work, from reading its input to the end of its check. Claude Code stops a hook
 * after the `timeout` of its configuration (10 seconds for the workspace and worktree hooks), and a stopped hook adds
 * nothing to the session. The deadline leaves the rest of that time to what it cannot bound: Node starting (about half a
 * second), and the cleanup after an interruption, which waits for the finalizers that kill a child that is still
 * running, up to its `forceKillAfter` (1 second) and a second more.
 */
export const SESSION_START_DEADLINE = Duration.seconds(6);
