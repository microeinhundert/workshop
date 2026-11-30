import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Order } from 'effect';

import { MAX_SAVED_FAVORITES } from '#src/features/snapshots/model/snapshot-saved.ts';
import { lastPage, recentSnapshots, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';

/**
 * The order of snapshot summaries by snapshot ID.
 */
const BY_ID = Order.mapInput(Order.String, (summary: { readonly id: string }) => {
  return summary.id;
});

describe('Saved snapshots', () => {
  it.live('lists no favorites for a person who saved none', () => {
    return Effect.gen(function* () {
      const fixture = yield* snapshotToolStudio({
        details: [],
        search: () => {
          return lastPage([]);
        },
      });

      const saved = yield* fixture.tool('snapshot_saved');

      assert.deepStrictEqual(saved, {
        favoriteCount: 0,
        favorites: [],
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
    });
  });
});
