import { Duration } from 'effect';

/**
 * Longest a single status call may wait for a generation to settle, so one request stays well inside
 * client and Worker time limits.
 */
export const MAX_POLL_WAIT_SECONDS = 20;

/**
 * Pause between provider checks while waiting, which is also the retry delay suggested to clients.
 */
export const POLL_CHECK_INTERVAL = Duration.seconds(2);

/**
 * Upper bound for one provider status request, so a slow BFL response cannot stall the whole wait.
 */
export const POLL_REQUEST_TIMEOUT = Duration.seconds(15);
