import { Array, Context, Effect, Layer } from 'effect';

import { SnapshotChoiceService } from '#src/features/snapshots/lib/snapshot-choice-service.ts';
import { SnapshotChoices } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import { SnapshotCollections } from '#src/features/snapshots/model/snapshot-collection-repository.ts';
import { MAX_SAVED_COLLECTION_SNAPSHOTS, MAX_SAVED_COLLECTIONS } from '#src/features/snapshots/model/snapshot-saved-collections.ts';
import { MAX_SAVED_FAVORITES, savedSnapshots } from '#src/features/snapshots/model/snapshot-saved.ts';

/**
 * Builds the use case that reads what the person saved under the licence mode their choices hold.
 */
const make = Effect.gen(function* () {
  const snapshotChoice = yield* SnapshotChoiceService;

  /**
   * What the person saved, as a model reads it under their saved licence mode: only the newest favorites, the newest
   * collections and the newest snapshots of each of those are read, with the counts of all.
   */
  const readSavedSnapshots = Effect.fn('Snapshots.readSavedSnapshots')(function* () {
    const snapshotChoices = yield* SnapshotChoices;
    const snapshotCollections = yield* SnapshotCollections;
    const licenceMode = yield* snapshotChoice.licenceMode;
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

  return {
    readSavedSnapshots,
  };
});

/**
 * The use case on what the person saved as a model reads it. It resolves the signed-in user's repositories per call.
 */
export class SnapshotSavedService extends Context.Service<SnapshotSavedService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-saved-service/SnapshotSavedService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
