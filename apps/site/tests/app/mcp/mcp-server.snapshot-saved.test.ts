import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@studio/test-kit/shared/lib/first-of.ts';
import { Array, Effect, Order } from 'effect';

import { MAX_SAVED_COLLECTION_SNAPSHOTS, MAX_SAVED_COLLECTIONS } from '#src/features/snapshots/model/snapshot-saved-collections.ts';
import { MAX_SAVED_FAVORITES } from '#src/features/snapshots/model/snapshot-saved.ts';
import { lastPage, recentSnapshots, saveCollection, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';

/**
 * The order of snapshot summaries by snapshot ID.
 */
const BY_ID = Order.mapInput(Order.String, (summary: { readonly id: string }) => {
  return summary.id;
});

describe('Saved snapshots', () => {
  it.live('lists no favorites and no collections for a person who saved none', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage([]);
        },
      });

      const saved = yield* fixture.tool('snapshot_saved');

      assert.deepStrictEqual(saved, {
        collectionCount: 0,
        collections: [],
        favoriteCount: 0,
        favorites: [],
        notes: [],
      });
    });
  });

  it.live('lists the favorites as the same snapshot summaries a search returns', () => {
    return Effect.gen(function* () {
      const snapshots = yield* recentSnapshots(['cc-by-sa', 'cc-by-sa']);

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage(snapshots);
        },
      });

      const client = yield* fixture.rpc();

      yield* Effect.forEach(
        snapshots,
        (snapshot) => {
          return client.FavoriteSnapshot({
            snapshot,
          });
        },
        {
          concurrency: 1,
        },
      );

      const found = yield* fixture.tool('snapshot_search');
      const saved = yield* fixture.tool('snapshot_saved');

      assert.strictEqual(saved.favoriteCount, 2);
      assert.deepStrictEqual(Array.sort(saved.favorites, BY_ID), Array.sort(found.snapshots, BY_ID));
    });
  });

  it.live('lists each collection with its name, size and the snapshots in it as summaries', () => {
    return Effect.gen(function* () {
      const snapshots = yield* recentSnapshots(['cc-by-sa', 'cc-by']);

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage(snapshots);
        },
      });

      yield* saveCollection(fixture, 'summer', snapshots);

      const found = yield* fixture.tool('snapshot_search');
      const saved = yield* fixture.tool('snapshot_saved');
      const collection = yield* firstOf(saved.collections);

      assert.strictEqual(saved.collectionCount, 1);
      assert.deepStrictEqual([collection.name, collection.size], ['summer', 2]);
      assert.deepStrictEqual(Array.sort(collection.snapshots, BY_ID), Array.sort(found.snapshots, BY_ID));
      assert.deepStrictEqual(saved.notes, []);
    });
  });

  it.live('shows the newest snapshots and collections only and says in notes what a limit left out', () => {
    return Effect.gen(function* () {
      const snapshots = yield* recentSnapshots(Array.replicate('cc-by-sa', MAX_SAVED_COLLECTION_SNAPSHOTS + 2));

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage([]);
        },
      });

      yield* Effect.forEach(
        Array.range(1, MAX_SAVED_COLLECTIONS),
        (index) => {
          return saveCollection(fixture, `extra-${index}`, []);
        },
        {
          concurrency: 1,
        },
      );

      yield* saveCollection(fixture, 'big', snapshots);

      const saved = yield* fixture.tool('snapshot_saved');

      const big = yield* firstOf(
        Array.filter(saved.collections, (collection) => {
          return collection.name === 'big';
        }),
      );

      assert.strictEqual(saved.collectionCount, MAX_SAVED_COLLECTIONS + 1);
      assert.lengthOf(saved.collections, MAX_SAVED_COLLECTIONS);
      assert.lengthOf(big.snapshots, MAX_SAVED_COLLECTION_SNAPSHOTS);
      assert.include(saved.notes, `Showing the newest ${MAX_SAVED_COLLECTIONS} of ${MAX_SAVED_COLLECTIONS + 1} collections.`);
      assert.include(saved.notes, `Showing the newest ${MAX_SAVED_COLLECTION_SNAPSHOTS} of ${MAX_SAVED_COLLECTION_SNAPSHOTS + 2} snapshots of the collection big.`);
    });
  });

  it.live('lists at most the newest favorites and counts them all', () => {
    return Effect.gen(function* () {
      const snapshots = yield* recentSnapshots(Array.replicate('cc-by-sa', MAX_SAVED_FAVORITES + 1));

      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage([]);
        },
      });

      const client = yield* fixture.rpc();

      yield* Effect.forEach(
        snapshots,
        (snapshot) => {
          return client.FavoriteSnapshot({
            snapshot,
          });
        },
        {
          concurrency: 1,
        },
      );

      const saved = yield* fixture.tool('snapshot_saved');

      assert.strictEqual(saved.favoriteCount, MAX_SAVED_FAVORITES + 1);
      assert.lengthOf(saved.favorites, MAX_SAVED_FAVORITES);
      assert.deepStrictEqual(saved.notes, [`Showing the newest ${MAX_SAVED_FAVORITES} of ${MAX_SAVED_FAVORITES + 1} favorites.`]);
    });
  });
});
