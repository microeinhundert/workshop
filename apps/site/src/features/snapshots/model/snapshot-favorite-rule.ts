import { Option, Predicate, Result } from 'effect';

import { MAX_FAVORITES, type SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';
import { NotFoundError, ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure of rating a snapshot that is no favorite.
 */
const notFavorite = () => {
  return NotFoundError.make({
    message: 'Save the snapshot as a favorite before rating it',
  });
};

/**
 * The favorite a rating was saved on, failing not found when the snapshot is no favorite.
 */
export const requireFavoriteSnapshot = (saved: Option.Option<SnapshotFavorite>): Result.Result<SnapshotFavorite, NotFoundError> => {
  return Result.fromOption(saved, notFavorite);
};

/**
 * The failure of saving a new favorite once the person keeps the most there may be.
 */
const noRoom = () => {
  return ValidationError.make({
    message: `You can keep at most ${MAX_FAVORITES} favorites: take one back to save another`,
  });
};

/**
 * Whether a save kept the favorite, failing with a validation failure when the person keeps the most there may be.
 */
export const requireRoomForFavorite = (isSaved: boolean): Result.Result<boolean, ValidationError> => {
  return Result.fromOption(Option.liftPredicate(isSaved, Predicate.isTruthy), noRoom);
};
