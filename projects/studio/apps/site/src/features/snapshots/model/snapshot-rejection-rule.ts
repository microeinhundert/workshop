import { DateTime, Option, Result } from 'effect';

import { MAX_REJECTIONS, type SnapshotRejectionChoice } from '#src/features/snapshots/model/snapshot-choices.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * A press as the server takes it: one stamped ahead of the server's clock counts as pressed now, so a device whose
 * clock runs ahead cannot hold a choice against every later press of a correct one.
 */
export const pressedBy = (choice: SnapshotRejectionChoice, now: DateTime.Utc): SnapshotRejectionChoice => {
  return {
    ...choice,
    chosenAt: DateTime.min(choice.chosenAt, now),
  };
};

/**
 * The failure of rejecting another snapshot once the person keeps the most rejections there may be.
 */
const noRoom = () => {
  return ValidationError.make({
    message: `You can reject at most ${MAX_REJECTIONS} snapshots: take one back to reject another`,
  });
};

/**
 * Whether the snapshot of a press is rejected, as its save left it: the state the save answers, or, when it kept no
 * choice because the person keeps the most there may be, not rejected for a rejection taken back and a validation
 * failure for a new one.
 */
export const requireKeptRejection = (stored: Option.Option<boolean>, { isRejected }: SnapshotRejectionChoice): Result.Result<boolean, ValidationError> => {
  if (Option.isNone(stored) && !isRejected) {
    return Result.succeed(false);
  }

  return Result.fromOption(stored, noRoom);
};
