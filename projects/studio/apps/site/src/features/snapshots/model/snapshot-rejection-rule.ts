import { DateTime, Duration, Option, Result } from 'effect';

import { MAX_REJECTIONS, type SnapshotRejectionChoice } from '#src/features/snapshots/model/snapshot-choices.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * How far ahead of the server's clock a press may be stamped and keep its stamp: the ordinary drift between a device's
 * clock and the server's.
 */
const CLOCK_DRIFT_TOLERATED = Duration.minutes(5);

/**
 * A press as the server takes it: one stamped further ahead of the server's clock than the drift tolerated counts as
 * pressed now, so a device whose clock runs far ahead cannot hold a choice against every later press of a correct
 * one, while the presses of a device inside the tolerance keep their order. A press stamped ahead by less than the
 * tolerance keeps its stamp, so it outranks the presses of a correct clock for as long as it is ahead; the tolerance
 * trades that for the order of the presses of one device, which clamping every press to the server's clock would lose
 * whenever their saves arrive out of order. Clamping touches only a stamp in the future: a press queued offline for
 * longer than `UNDONE_REJECTION_KEPT` keeps its old stamp, so when it arrives after the row of the undo that should
 * beat it was purged it finds nothing to lose to and brings the rejection back.
 */
export const pressedBy = (choice: SnapshotRejectionChoice, now: DateTime.Utc): SnapshotRejectionChoice => {
  if (DateTime.isLessThanOrEqualTo(choice.chosenAt, DateTime.addDuration(now, CLOCK_DRIFT_TOLERATED))) {
    return choice;
  }

  return {
    ...choice,
    chosenAt: now,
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
 * choice because the person keeps the most rows there may be, not rejected for a rejection taken back (the snapshot
 * has no row, so it is not rejected) and a validation failure for a new rejection.
 */
export const requireKeptRejection = (stored: Option.Option<boolean>, { isRejected }: SnapshotRejectionChoice): Result.Result<boolean, ValidationError> => {
  if (Option.isNone(stored) && !isRejected) {
    return Result.succeed(false);
  }

  return Result.fromOption(stored, noRoom);
};
