import { assert, describe, it } from '@effect/vitest';
import { SnapshotCursorSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-cursor.ts';

import { DEFAULT_SNAPSHOT_PREFERENCES } from '#src/features/snapshots/model/snapshot-choices.ts';
import { MAX_FOUND_SNAPSHOTS, searchStartOf } from '#src/features/snapshots/model/snapshot-find-request.ts';

describe('The search a request starts', () => {
  it('keeps the saved defaults, the licence mode among them, for every filter the request leaves out', () => {
    const start = searchStartOf(
      {
        ...DEFAULT_SNAPSHOT_PREFERENCES,
        licenceMode: 'noncommercial',
        locationEvidence: 'with-inferred',
      },
      {},
    );

    assert.strictEqual(start.filters.licenceMode, 'noncommercial');
    assert.strictEqual(start.filters.locationEvidence, 'with-inferred');
    assert.notProperty(start, 'cursor');
  });

  it('narrows the saved defaults by the filters the request names', () => {
    const start = searchStartOf(DEFAULT_SNAPSHOT_PREFERENCES, {
      minMegapixels: 8,
      orientation: 'portrait',
      scene: 'domestic',
      setting: 'indoor',
      text: 'living room',
    });

    assert.deepStrictEqual(start.filters, {
      ...DEFAULT_SNAPSHOT_PREFERENCES,
      minMegapixels: 8,
      orientation: 'portrait',
      scene: 'domestic',
      setting: 'indoor',
      text: 'living room',
    });
  });

  it('asks for a page of the most snapshots a model is shown', () => {
    const start = searchStartOf(DEFAULT_SNAPSHOT_PREFERENCES, {});

    assert.strictEqual(start.pageSize, MAX_FOUND_SNAPSHOTS);
  });

  it('continues after the page whose cursor the request names', () => {
    const cursor = SnapshotCursorSchema.make('after-page-one');

    const start = searchStartOf(DEFAULT_SNAPSHOT_PREFERENCES, {
      cursor,
    });

    assert.strictEqual(start.cursor, cursor);
    assert.notProperty(start.filters, 'cursor');
  });
});
