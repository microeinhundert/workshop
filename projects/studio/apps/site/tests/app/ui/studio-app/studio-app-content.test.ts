import { assert, describe, it } from '@effect/vitest';
import { Array, HashSet } from 'effect';

import { pageKeyOf } from '#src/app/ui/studio-app/studio-app-content.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { SUMMER_ID, WINTER_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

describe('Studio app page keys', () => {
  it('give the Snapshot Finder search and its favorites one key', () => {
    assert.strictEqual(pageKeyOf(StudioRoute.Snapshots()), pageKeyOf(StudioRoute.SnapshotFavorites()));
  });

  it('give the Snapshot Finder search, its collections and each collection one key, so a save in flight outlives the move between them', () => {
    const keys = Array.map(
      [
        StudioRoute.Snapshots(),
        StudioRoute.SnapshotCollections(),
        StudioRoute.SnapshotCollection({
          params: {
            collectionId: SUMMER_ID,
          },
        }),
        StudioRoute.SnapshotCollection({
          params: {
            collectionId: WINTER_ID,
          },
        }),
      ],
      pageKeyOf,
    );

    assert.strictEqual(HashSet.size(HashSet.fromIterable(keys)), 1);
  });

  it('give two routes of other pages their own keys', () => {
    assert.notStrictEqual(pageKeyOf(StudioRoute.Library()), pageKeyOf(StudioRoute.Groups()));
  });
});
