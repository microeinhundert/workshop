import { Array, Schema } from 'effect';

import type { SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { SnapshotCollection, SnapshotCollectionMembersSchema } from '#src/features/snapshots/model/snapshot-collections.ts';
import { MAX_SAVED_COLLECTION_SNAPSHOTS, MAX_SAVED_COLLECTIONS, savedCollections, SavedCollectionsSchema } from '#src/features/snapshots/model/snapshot-saved-collections.ts';
import { snapshotSummary, SnapshotSummarySchema } from '#src/features/snapshots/model/snapshot-summary.ts';

/**
 * The most favorites a model is shown at once.
 */
export const MAX_SAVED_FAVORITES = 50;

/**
 * What a person saved, as a model reads it: their favorites, newest first, at most {@link MAX_SAVED_FAVORITES} as
 * summaries with how many there are, their collections as {@link SavedCollectionsSchema} reads them, and notes that
 * say what a limit left out, so no list is cut silently.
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
 * A note that a list shows only its newest items, or none when it shows them all.
 */
const noteOn = (what: string, shown: number, total: number): readonly string[] => {
  if (total <= shown) {
    return [];
  }

  return [`Showing the newest ${shown} of ${total} ${what}.`];
};

/**
 * The notes for what the limits left out of the favorites, the collections and each collection's snapshots.
 */
const notesOf = (saved: Pick<SavedSnapshots, 'collectionCount' | 'collections' | 'favoriteCount'>): readonly string[] => {
  return [
    ...noteOn('favorites', MAX_SAVED_FAVORITES, saved.favoriteCount),
    ...noteOn('collections', MAX_SAVED_COLLECTIONS, saved.collectionCount),
    ...Array.flatMap(saved.collections, (collection) => {
      return noteOn(`snapshots of the collection ${collection.name}`, MAX_SAVED_COLLECTION_SNAPSHOTS, collection.size);
    }),
  ];
};

/**
 * What a person saved as a model reads it: the newest favorites and the newest collections with their newest snapshots,
 * as summaries, their counts and the notes on what was left out.
 */
export const savedSnapshots = (favorites: readonly SnapshotFavorite[], collections: readonly SnapshotCollection[], listed: readonly (typeof SnapshotCollectionMembersSchema.Type)[]): SavedSnapshots => {
  const read = {
    ...savedCollections(collections, listed),
    favoriteCount: favorites.length,
    favorites: Array.map(Array.take(favorites, MAX_SAVED_FAVORITES), (favorite) => {
      return snapshotSummary(favorite.snapshot);
    }),
  };

  return {
    ...read,
    notes: notesOf(read),
  };
};
