import { Duration } from 'effect';

/**
 * How long a session-start check may take by default before it is interrupted and says why. Claude Code stops a hook
 * after the `timeout` of its configuration (10 seconds is the usual one for a session start), and a stopped hook adds
 * nothing to the session; the rest of that time covers what the deadline cannot bound: the bin starting and loading the
 * configuration, and the cleanup after an interruption, which waits for a command that is still running to be killed
 * (a second of grace, then up to a second more).
 */
export const SESSION_START_DEADLINE = Duration.seconds(6);

/**
 * The Policy timeout of a session-start check: its deadline and the cleanup after it, so the check, not the
 * dispatcher, says why it could not finish.
 */
export const SESSION_START_TIMEOUT = Duration.seconds(9);

/**
 * How long a command a session-start check runs gets to stop once its call is interrupted, before it is killed. An
 * interruption waits for that kill, so this time (and about a second more for the kill itself) comes on top of the
 * deadline.
 */
export const COMMAND_SHUTDOWN_GRACE = Duration.seconds(1);
