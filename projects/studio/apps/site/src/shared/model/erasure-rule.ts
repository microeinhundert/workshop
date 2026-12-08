import { Duration, Result } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * How long ago work may have started and still be running: a submission is paid for and recorded within its deadline,
 * and BFL answers or times out within 30 seconds, so a user erases their data only once nothing they own is younger.
 */
export const ERASURE_GRACE = Duration.minutes(5);

/**
 * Fails while the user has recent work, which the erasure leaves untouched: a generation that was started, or a draft
 * that a submission claimed, within the grace period.
 */
export const requireErasable = (isFenced: boolean): Result.Result<void, ValidationError> => {
  if (!isFenced) {
    return Result.fail(
      ValidationError.make({
        message: 'A generation started in the last five minutes may still be running: try again once it has finished, nothing was deleted',
      }),
    );
  }

  return Result.void;
};
