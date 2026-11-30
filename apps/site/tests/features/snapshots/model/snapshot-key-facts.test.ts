import { assert, describe, it } from '@effect/vitest';

import { keyFactsOf } from '#src/features/snapshots/model/snapshot-key-facts.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';

describe('Snapshot key facts', () => {
  it('reads the original’s size, orientation and format, in that order', () => {
    assert.deepStrictEqual(keyFactsOf(commonsSnapshotDetail(7)), [
      {
        kind: 'dimensions',
        label: '4000 × 3000 · 12 MP',
      },
      {
        kind: 'orientation',
        label: 'Landscape',
      },
      {
        kind: 'format',
        label: 'JPEG',
      },
    ]);
  });
});
