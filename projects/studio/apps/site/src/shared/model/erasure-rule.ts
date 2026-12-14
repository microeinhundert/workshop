import { Duration, Result } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { ERASURE_GRACE } from '#src/shared/model/submission-windows.ts';

/**
 * The grace period in words, as the refusal and the erasure dialog tell it.
 */
export const ERASURE_GRACE_TEXT = `${Duration.toMinutes(ERASURE_GRACE)} minutes`;

/**
 * Fails while the user has recent work, which the erasure leaves untouched: a generation that was started, or a draft
 * that a submission claimed, within the grace period. The refusal says what is true: the records batch found the work
 * before it deleted anything, so nothing was deleted.
 */
export const requireErasable = (isErasable: boolean): Result.Result<void, ValidationError> => {
  if (!isErasable) {
    return Result.fail(
      ValidationError.make({
        message: `Your data was not erased: a generation started in the last ${ERASURE_GRACE_TEXT} may still be running. Try again ${ERASURE_GRACE_TEXT} after it started`,
      }),
    );
  }

  return Result.void;
};
