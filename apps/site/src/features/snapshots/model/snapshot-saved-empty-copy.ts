import { LookupTable } from '@studio/effect-kit';

import type { EmptyListingCopy } from '#src/shared/model/empty-listing-copy.ts';

/**
 * Which list of saved snapshots is empty: the favorites, or one collection.
 */
export type SnapshotSavedListKind = 'collection' | 'favorites';

/**
 * What the placeholder of an empty list of saved snapshots says, and whether the list stands below the tools of its page
 * (a collection's rename and delete), which the placeholder then makes room for.
 */
export interface SnapshotSavedEmptyCopy extends EmptyListingCopy {
  readonly isBelowContent: boolean;
}

/**
 * What the placeholder of each empty list of saved snapshots says.
 */
export const SNAPSHOT_SAVED_EMPTY_COPY = LookupTable.make<SnapshotSavedListKind, SnapshotSavedEmptyCopy>({
  collection: {
    isBelowContent: true,
    note: 'Keep what fits together',
    text: 'Open a snapshot and press this collection in its details to add it here.',
    title: 'This collection is empty',
  },
  favorites: {
    isBelowContent: false,
    note: 'Star it. Find it here.',
    text: 'Open a snapshot and press F, or its Favorite button, and it appears here.',
    title: 'No favorites yet',
  },
});
