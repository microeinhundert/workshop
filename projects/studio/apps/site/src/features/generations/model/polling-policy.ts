import { Duration } from 'effect';

/**
 * Longest a single status call may wait for a generation to settle, so one request stays well inside
 * client and Worker time limits.
 */
export const MAX_POLL_WAIT = Duration.seconds(20);

/**
 * Pause between provider checks while waiting, which is also the retry delay suggested to clients.
 */
export const POLL_CHECK_INTERVAL = Duration.seconds(2);

/**
 * Upper bound for one provider status request, so a slow BFL response cannot stall the whole wait.
 */
export const POLL_REQUEST_TIMEOUT = Duration.seconds(15);

/**
 * Whether and when a client should check again: after the check interval while the generation or group can still
 * change, and with no delay once it cannot.
 */
export const pollingGuidance = (continuePolling: boolean) => {
  if (!continuePolling) {
    return {
      continuePolling: false,
    };
  }

  return {
    continuePolling: true,
    retryAfterSeconds: Duration.toSeconds(POLL_CHECK_INTERVAL),
  };
};
