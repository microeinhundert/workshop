import { Duration, Function, Option } from 'effect';

import type { RuleMatchers } from '#src/features/config/lib/built-in-constructor.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';

/**
 * How long a session-start check may take by default before it is interrupted and says why. Claude Code stops a hook
 * after the `timeout` of its configuration (10 seconds is the usual one for a session start), and a stopped hook adds
 * nothing to the session; the rest of that time covers what the deadline cannot bound: the bin starting and loading the
 * configuration, and the cleanup after an interruption (see {@link sessionStartTimeout}).
 */
export const SESSION_START_DEADLINE = Duration.seconds(6);

/**
 * How long a command a session-start check runs gets to stop once its call is interrupted, before it is killed. An
 * interruption waits for that kill, so this time (and about a second more for the kill itself) comes on top of the
 * deadline.
 */
export const COMMAND_SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * What the timeout of a Policy that runs a command under a deadline adds to that deadline: the grace of an interrupted
 * command ({@link COMMAND_SHUTDOWN_GRACE}), a second for its kill and a second of margin for the Policy to say why it
 * stopped, as a session-start check builds its context.
 */
export const COMMAND_CLEANUP_ALLOWANCE = Duration.sum(COMMAND_SHUTDOWN_GRACE, Duration.seconds(2));

/**
 * The deadline of a session-start check whose options give `deadlineMillis`, else {@link SESSION_START_DEADLINE}.
 */
export const sessionStartDeadline = (deadlineMillis: Option.Option<number>): Duration.Duration => {
  return Option.match(deadlineMillis, {
    onNone: Function.constant(SESSION_START_DEADLINE),
    onSome: Duration.millis,
  });
};

/**
 * The Policy timeout of a session-start check with the given deadline: the deadline and the cleanup after it, so the
 * check, not the dispatcher, says why it could not finish, whatever deadline the options give.
 */
export const sessionStartTimeout = (deadline: Duration.Duration): Duration.Duration => {
  return Duration.sum(deadline, COMMAND_CLEANUP_ALLOWANCE);
};

/**
 * The Policy timeout of a session-start check with the default deadline: 9 seconds, within the 10 seconds Claude Code
 * usually gives a session-start hook.
 */
export const SESSION_START_TIMEOUT: Duration.Duration = sessionStartTimeout(SESSION_START_DEADLINE);

/**
 * The calls a session-start check of the worktree runs for: the session start, and the first tool call of an agent in a
 * linked worktree, which gets no session start of its own (`worktreeFirstCallRule`). Only Bash and the editing tools,
 * whose calls the kit's hook screens anyway, so the check adds no hook to any other tool's calls.
 */
export const WORKTREE_CHECK_MATCHERS: RuleMatchers = {
  events: ['SessionStart', 'PreToolUse'],
  tools: ['Bash', ...EDITING_TOOLS],
};
