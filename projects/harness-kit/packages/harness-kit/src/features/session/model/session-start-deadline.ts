import { Duration, Function, Option } from 'effect';

import { COMMAND_CLEANUP_ALLOWANCE } from '#src/shared/model/command-cleanup.ts';

/**
 * How long a session-start check may take by default before it is interrupted and says why. Claude Code stops a hook
 * after the `timeout` of its configuration (10 seconds is the usual one for a session start), and a stopped hook adds
 * nothing to the session; the rest of that time covers what the deadline cannot bound: the bin starting and loading the
 * configuration, and the cleanup after an interruption (see {@link sessionStartTimeout}).
 */
export const SESSION_START_DEADLINE = Duration.seconds(6);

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
