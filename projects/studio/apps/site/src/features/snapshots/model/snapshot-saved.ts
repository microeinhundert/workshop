import type { LicenceMode } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { Array, pipe, Schema } from 'effect';

import type { NewestFavorites } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import type { SnapshotCollection } from '#src/features/snapshots/model/snapshot-collections.ts';
import { type CollectionWithMembers, hiddenInCollection, MAX_SAVED_COLLECTION_SNAPSHOTS, MAX_SAVED_COLLECTIONS, savedCollections, SavedCollectionsSchema } from '#src/features/snapshots/model/snapshot-saved-collections.ts';
import { isShownUnder, snapshotSummary, SnapshotSummarySchema } from '#src/features/snapshots/model/snapshot-summary.ts';

/**
 * The most favorites a model is shown at once.
 */
export const MAX_SAVED_FAVORITES = 50;

/**
 * What a person saved, as a model reads it: the newest of their favorites, at most {@link MAX_SAVED_FAVORITES}, as
 * summaries with how many there are, their collections as {@link SavedCollectionsSchema} reads them, and notes that say
 * what a limit or the licence mode left out, so no list is cut silently. A model is shown only what the saved licence mode
 * allows.
 */
export const SavedSnapshotsSchema = Schema.Struct({
  ...SavedCollectionsSchema.fields,
  favoriteCount: Schema.Int,
  favorites: Schema.Array(SnapshotSummarySchema),
  notes: Schema.Array(Schema.String),
});

/**
 * What a person saved, as {@link SavedSnapshotsSchema} decodes it.
 */
export type SavedSnapshots = typeof SavedSnapshotsSchema.Type;

/**
 * What a person saved as the use case reads it: their newest favorites with the count of all, their collections, and the
 * newest snapshots of the newest collections.
 */
export interface SavedRead {
  readonly collections: readonly SnapshotCollection[];
  readonly favorites: NewestFavorites;
  readonly listed: readonly CollectionWithMembers[];
}

/**
 * A note that a list shows only its newest items, or none when it shows them all.
 */
const limitNote = (what: string, shown: number, total: number): readonly string[] => {
  if (total <= shown) {
    return [];
  }

  return [`Showing the newest ${shown} of ${total} ${what}.`];
};

/**
 * A note that some of the newest items are left out because their licence is not allowed under the saved licence mode, or
 * none when none are.
 */
const licenceNote = (what: string, hidden: number, mode: LicenceMode): readonly string[] => {
  if (hidden === 0) {
    return [];
  }

  return [`Left out ${hidden} of the newest ${what}: their licence is not allowed under the ${mode} licence mode.`];
};

/**
 * The notes for what the limits and the licence mode left out of the favorites, the collections and each collection's
 * snapshots.
 */
const notesOf = (read: SavedRead, mode: LicenceMode, hiddenFavorites: number): readonly string[] => {
  return [
    ...limitNote('favorites', MAX_SAVED_FAVORITES, read.favorites.count),
    ...licenceNote('favorites', hiddenFavorites, mode),
    ...limitNote('collections', MAX_SAVED_COLLECTIONS, read.collections.length),
    ...Array.flatMap(read.listed, (listed) => {
      return [...limitNote(`snapshots of the collection ${listed.collection.name}`, MAX_SAVED_COLLECTION_SNAPSHOTS, listed.collection.size), ...licenceNote(`snapshots of the collection ${listed.collection.name}`, hiddenInCollection(mode, listed), mode)];
    }),
  ];
};

/**
 * What a person saved as a model reads it under the licence mode: the newest favorites and the newest collections with their
 * newest snapshots the mode allows, as summaries, their counts and the notes on what was left out.
 */
export const savedSnapshots = (read: SavedRead, mode: LicenceMode): SavedSnapshots => {
  const shown = Array.filter(read.favorites.favorites, (favorite) => {
    return isShownUnder(mode, favorite.snapshot);
  });

  return {
    ...savedCollections(read.collections, read.listed, mode),
    favoriteCount: read.favorites.count,
    favorites: pipe(
      shown,
      Array.map((favorite) => {
        return snapshotSummary(favorite.snapshot);
      }),
    ),
    notes: notesOf(read, mode, read.favorites.favorites.length - shown.length),
  };
};
