import { Array, Effect } from 'effect';

import { savedLicenceMode } from '#src/features/snapshots/lib/saved-licence-mode.ts';
import { SnapshotChoices } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import { SnapshotCollections } from '#src/features/snapshots/model/snapshot-collection-repository.ts';
import { MAX_SAVED_COLLECTION_SNAPSHOTS, MAX_SAVED_COLLECTIONS } from '#src/features/snapshots/model/snapshot-saved-collections.ts';
import { MAX_SAVED_FAVORITES, savedSnapshots } from '#src/features/snapshots/model/snapshot-saved.ts';

/**
 * What the person saved, as a model reads it under their saved licence mode: only the newest favorites, the newest
 * collections and the newest snapshots of each of those are read, with the counts of all.
 */
const readSavedSnapshots = Effect.fn('Snapshots.readSavedSnapshots')(function* () {
  const snapshotChoices = yield* SnapshotChoices;
  const snapshotCollections = yield* SnapshotCollections;
  const licenceMode = yield* savedLicenceMode;
  const favorites = yield* snapshotChoices.newestFavorites(MAX_SAVED_FAVORITES);
  const collections = yield* snapshotCollections.list;

  const found = yield* Effect.forEach(
    Array.take(collections, MAX_SAVED_COLLECTIONS),
    (collection) => {
      return snapshotCollections.members(collection.id, MAX_SAVED_COLLECTION_SNAPSHOTS);
    },
    {
      concurrency: 1,
    },
  );

  return savedSnapshots(
    {
      collections,
      favorites,
      listed: Array.getSomes(found),
    },
    licenceMode,
  );
});

/**
 * The use case on what the person saved as a model reads it. It resolves the signed-in user's repositories per call.
 */
export const snapshotSavedOperations = {
  readSavedSnapshots,
};
