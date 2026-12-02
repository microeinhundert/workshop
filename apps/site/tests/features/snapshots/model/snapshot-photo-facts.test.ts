import { assert, describe, it } from '@effect/vitest';
import { CaptureDateEvidence } from '@microeinhundert/studio-image-search/shared/model/capture-date.ts';
import { SnapshotDetailSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { Array, Record, Struct } from 'effect';

import { cameraLabel, captureDateLabel, fileSizeLabel } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
import { type PhotoFact, photoFactsOf, photoSubtitle } from '#src/features/snapshots/model/snapshot-photo-facts.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The detail the examples read.
 */
const DETAIL = commonsSnapshotDetail(7);

/**
 * A detail of a photograph the provider states no creator, capture date or download of.
 */
const BARE = SnapshotDetailSchema.make({
  ...Struct.omit(DETAIL, ['creator', 'download']),
  camera: {
    kind: 'unknown',
  },
  captureDate: CaptureDateEvidence.cases.Unknown.make({}),
});

/**
 * The facts of a detail as a dictionary of their values by name.
 */
const valuesOf = (facts: readonly PhotoFact[]) => {
  return Record.fromEntries(
    Array.map(facts, (fact) => {
      return [fact.term, fact.value];
    }),
  );
};

describe('Snapshot photo facts', () => {
  it('reads the source, the licence and the size of the original as the subtitle of the panel', () => {
    assert.strictEqual(photoSubtitle(DETAIL), 'Commons · CC BY-SA 4.0 · 4000 × 3000 · 12 MP');
  });

  it('states the licence, the dimensions, the format, the file size, the capture date and the creator of a detail', () => {
    assert.deepStrictEqual(valuesOf(photoFactsOf(DETAIL)), {
      Camera: cameraLabel(DETAIL.camera),
      'Capture date': 'March 14, 2025',
      Creator: 'Ada Example',
      Dimensions: '4000 × 3000 px',
      'File size': '5.2 MB',
      Format: 'JPEG',
      Licence: 'CC BY-SA 4.0',
    });
  });

  it('reads unknown where the provider states no creator, capture date, camera or file size', () => {
    const values = valuesOf(photoFactsOf(BARE));

    assert.deepStrictEqual([values.Creator, values['Capture date'], values.Camera, values['File size']], ['unknown', 'unknown', 'unknown', 'unknown']);
  });

  it('reads a capture date its sources disagree on as unclear', () => {
    const conflicting = CaptureDateEvidence.cases.Conflicting.make({
      dates: ['2025-03-14', '2025-03-15'],
    });

    assert.strictEqual(captureDateLabel(conflicting), 'Unclear: 2025-03-14 or 2025-03-15');
  });

  it('reads the size of the original on disk in megabytes', () => {
    assert.strictEqual(fileSizeLabel(DETAIL), '5.2 MB');
  });
});
