import { type Option, Result } from 'effect';

import type { SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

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
