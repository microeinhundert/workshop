import { Result } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Fails while a draft is in use: it has a generation or group that was not deleted, or a request claimed it and has no
 * generation yet. A draft's generations are addressed through it, so deleting it under them would leave results nobody
 * can reach, and a claim without a record is a submission about to be paid for.
 */
export const requireUnusedDraft = (isInUse: boolean): Result.Result<void, ValidationError> => {
  if (isInUse) {
    return Result.fail(
      ValidationError.make({
        message: 'This draft still has generations: delete them first, and wait for a submission that is still starting',
      }),
    );
  }

  return Result.void;
};
