import { Duration, Result, Schema } from 'effect';

import { MAX_POLL_WAIT } from '#src/features/generations/model/polling-policy.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The longest polling wait in whole seconds, the unit the request field counts in.
 */
const MAX_POLL_WAIT_SECONDS = /* @__PURE__ */ Duration.toSeconds(MAX_POLL_WAIT);

/**
 * How many seconds one poll may wait for a generation to settle: a whole number within the allowed window.
 */
export const PollWaitSecondsSchema = /* @__PURE__ */ Schema.Int.check(
  /* @__PURE__ */ Schema.isBetween({
    maximum: MAX_POLL_WAIT_SECONDS,
    minimum: 0,
  }),
);

/**
 * Whether a polling wait is a whole number of seconds within the allowed window.
 */
const isPollWait = /* @__PURE__ */ Schema.is(PollWaitSecondsSchema);

/**
 * The requested polling wait as a duration, failing unless it is a whole number of seconds within the allowed window.
 */
export const requirePollWait = (seconds: number): Result.Result<Duration.Duration, ValidationError> => {
  if (!isPollWait(seconds)) {
    return Result.fail(
      ValidationError.make({
        message: `Polling wait must be an integer from 0 to ${MAX_POLL_WAIT_SECONDS} seconds`,
      }),
    );
  }

  return Result.succeed(Duration.seconds(seconds));
};
