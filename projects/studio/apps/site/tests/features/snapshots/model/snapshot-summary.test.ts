import { assert, describe, it } from '@effect/vitest';
import { CaptureDateEvidence } from '@microeinhundert/studio-image-search/shared/model/capture-date.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { originOf } from '@microeinhundert/studio-image-search/shared/model/snapshot-origins.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';

import { snapshotSummary } from '#src/features/snapshots/model/snapshot-summary.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

describe('The summary of a snapshot', () => {
  it('names the place without its coordinate and keeps the evidence of the place and the capture date', () => {
    const summary = snapshotSummary(
      commonsSnapshotTakenOn(5, '2025-02-03', {
        country: 'DE',
        evidence: 'gps',
        point: {
          lat: 52.5163,
          lon: 13.3777,
        },
      }),
    );

    assert.deepStrictEqual(summary.place, {
      country: 'DE',
      evidence: 'gps',
    });
    assert.deepStrictEqual(
      summary.captureDate,
      CaptureDateEvidence.cases.Known.make({
        date: '2025-02-03',
        precision: 'day',
        source: 'description',
      }),
    );
  });

  it('holds the size of the original, the licence kind and the authenticity status', () => {
    const summary = snapshotSummary(commonsSnapshotTakenOn(5, '2025-02-03'));

    assert.deepStrictEqual(summary.size, {
      height: 3000,
      width: 4000,
    });
    assert.deepStrictEqual(summary.licence, {
      kind: 'cc-by-sa',
      name: 'CC BY-SA 4.0',
    });
    assert.strictEqual(summary.authenticity, 'no-guarantee');
  });

  it('gives the listings of one photograph by two providers the same origin key, so a model can tell they are one', () => {
    const commons = commonsSnapshotTakenOn(5, '2025-02-03');

    const openverse: Snapshot = {
      ...commonsSnapshotTakenOn(6, '2025-02-03'),
      alsoFrom: [originOf(commons)],
      id: SnapshotIdSchema.make('openverse:00000000-0000-4000-8000-000000000006'),
      provider: 'openverse',
    };

    assert.strictEqual(snapshotSummary(openverse).originKey, snapshotSummary(commons).originKey);
    assert.notStrictEqual(snapshotSummary(openverse).id, snapshotSummary(commons).id);
    assert.strictEqual(snapshotSummary(commons).originKey, commons.id);
  });
});
