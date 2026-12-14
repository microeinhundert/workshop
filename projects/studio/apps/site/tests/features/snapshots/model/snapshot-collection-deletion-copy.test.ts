import { assert, describe, it } from '@effect/vitest';

import { collectionDeletionDescription } from '#src/features/snapshots/model/snapshot-collection-deletion-copy.ts';

describe('Snapshot collection deletion copy', () => {
  it.each([
    {
      size: 0,
      snapshots: '0 snapshots',
    },
    {
      size: 1,
      snapshots: '1 snapshot',
    },
    {
      size: 4,
      snapshots: '4 snapshots',
    },
  ])('names a collection of $size with the $snapshots it deletes', ({ size, snapshots }) => {
    assert.strictEqual(
      collectionDeletionDescription({
        name: 'Beaches',
        size,
      }),
      `This deletes “Beaches” and the ${snapshots} listed in it. Snapshots you saved as favorites stay in your favorites.`,
    );
  });
});
