import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';

import { snapshotCardEyebrow, tileName } from '#src/features/snapshots/model/snapshot-card-labels.ts';

describe('Snapshot card labels', () => {
  it('names a card of one snapshot in the singular', () => {
    assert.strictEqual(snapshotCardEyebrow(1), 'Snapshot');
  });

  it('counts the snapshots of a card of several', () => {
    assert.strictEqual(snapshotCardEyebrow(12), '12 snapshots');
  });

  it('names a tile by its title once known', () => {
    assert.strictEqual(
      tileName({
        id: SnapshotIdSchema.make('commons:1'),
        title: 'Harbour at dusk',
      }),
      'Harbour at dusk',
    );
  });

  it('names a tile without a title by its snapshot ID', () => {
    assert.strictEqual(
      tileName({
        id: SnapshotIdSchema.make('commons:99'),
      }),
      'commons:99',
    );
  });
});
