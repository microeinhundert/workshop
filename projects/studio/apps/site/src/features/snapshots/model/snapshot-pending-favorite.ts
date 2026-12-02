import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { DateTime } from 'effect';

import type { SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';

/**
 * The instant a favorite shows with until the Worker answers: the epoch, a constant with no clock to read. The people
 * who see the favorite never see it, since no view shows when a favorite was saved, and the refetch replaces it.
 */
const PENDING_INSTANT = DateTime.makeUnsafe(0);

/**
 * The favorite a press shows before the Worker has saved it: the finder's record of the snapshot, no rating, no notes
 * and the epoch for the times the Worker sets.
 */
export const pendingFavorite = (snapshot: Snapshot): SnapshotFavorite => {
  return {
    licenceCheckedAt: PENDING_INSTANT,
    notes: '',
    savedAt: PENDING_INSTANT,
    snapshot,
  };
};
