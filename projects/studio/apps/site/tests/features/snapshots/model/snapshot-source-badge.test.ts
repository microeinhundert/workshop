import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';

import { sourceBadgeOf } from '#src/features/snapshots/model/snapshot-source-badge.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

describe('Snapshot source badge', () => {
  it('names the provider that listed the snapshot by its short name', () => {
    assert.deepStrictEqual(sourceBadgeOf(commonsSnapshotTakenOn(1, '2024-06-02')), {
      label: 'Commons',
      provider: 'commons',
    });
  });

  it('counts the other providers that list the snapshot too, each once', () => {
    const listedTwice: Snapshot = {
      ...commonsSnapshotTakenOn(1, '2024-06-02'),
      alsoFrom: [
        {
          id: SnapshotIdSchema.make('openverse:00000000-0000-4000-8000-000000000001'),
          provider: 'openverse',
          sourceUrl: 'https://commons.wikimedia.org/w/index.php?curid=1',
        },
        {
          id: SnapshotIdSchema.make('openverse:00000000-0000-4000-8000-000000000002'),
          provider: 'openverse',
          sourceUrl: 'https://commons.wikimedia.org/w/index.php?curid=1',
        },
      ],
    };

    assert.deepStrictEqual(sourceBadgeOf(listedTwice), {
      label: 'Commons +1',
      provider: 'commons',
    });
  });
});
