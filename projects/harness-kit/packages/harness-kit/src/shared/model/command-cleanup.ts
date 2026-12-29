import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Duration } from 'effect';

/**
 * What the timeout of a Policy that runs a command under a deadline adds to that deadline: the
 * grace of an interrupted command ({@link PROCESS_GRACE}), a second for its kill and a second
 * of margin for the Policy to say why it stopped, as a session-start check builds its context.
 */
export const COMMAND_CLEANUP_ALLOWANCE = Duration.sum(PROCESS_GRACE, Duration.seconds(2));
