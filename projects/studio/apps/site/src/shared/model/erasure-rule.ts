import { Duration, Result } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * How long ago work may have started and still be running: a submission is paid for and recorded within its deadline,
 * and BFL answers or times out within 30 seconds, so a user erases their data only once nothing they own is younger.
 */
export const ERASURE_GRACE = Duration.minutes(5);

/**
 * The grace period in words, as the refusal and the erasure dialog tell it.
 */
export const ERASURE_GRACE_TEXT = `${Duration.toMinutes(ERASURE_GRACE)} minutes`;

/**
 * Fails while the user has recent work, which the erasure leaves untouched: a generation that was started, or a draft
 * that a submission claimed, within the grace period. The refusal does not say whether something was deleted: work that
 * starts while the erasure runs is judged after its records went, so a retry finishes it.
 */
export const requireErasable = (isErasable: boolean): Result.Result<void, ValidationError> => {
  if (!isErasable) {
    return Result.fail(
      ValidationError.make({
        message: `Your data was not erased: a generation started in the last ${ERASURE_GRACE_TEXT} may still be running, or work started while erasing. Try again ${ERASURE_GRACE_TEXT} after it started`,
      }),
    );
  }

  return Result.void;
};
