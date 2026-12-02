import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Array, HashSet } from 'effect';

import type { SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';

/**
 * The snapshots without those the person rejected, in their order.
 */
export const withoutRejected = (snapshots: readonly Snapshot[], rejected: readonly SnapshotId[]): readonly Snapshot[] => {
  const hidden = HashSet.fromIterable(rejected);

  return Array.filter(snapshots, (snapshot) => {
    return !HashSet.has(hidden, snapshot.id);
  });
};

/**
 * The favorite saved under a snapshot id, when there is one.
 */
export const favoriteOf = (favorites: readonly SnapshotFavorite[], id: SnapshotId) => {
  return Array.findFirst(favorites, (favorite) => {
    return favorite.snapshot.id === id;
  });
};
