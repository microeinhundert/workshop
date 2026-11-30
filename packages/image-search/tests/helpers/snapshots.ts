import { CaptureDateEvidence } from '#src/shared/model/capture-date.ts';
import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { UNKNOWN_LOCATION } from '#src/shared/model/snapshot-location.ts';
import { type Snapshot, SnapshotSchema } from '#src/shared/model/snapshot.ts';

/**
 * Taken on 1 June 2024, inside the window on 28 November 2026.
 */
const TAKEN = CaptureDateEvidence.cases.Known.make({
  date: '2024-06-01',
  precision: 'day',
  source: 'description',
});

/**
 * A 4000 by 3000 original.
 */
const ORIGINAL = {
  height: 3000,
  mediaType: 'image/jpeg',
  width: 4000,
};

/**
 * A photograph without evidence of its setting.
 */
const NO_SETTING: Snapshot['setting'] = {
  reasons: [],
  status: 'unknown',
};

/**
 * A Commons snapshot that passes every strict rule on 28 November 2026: taken on 1 June 2024 with a camera, a
 * commercial licence and a 4000 by 3000 original; `overrides` replace its fields.
 */
export const snapshotWith = (pageId: number, overrides: Partial<Snapshot> = {}): Snapshot => {
  return SnapshotSchema.make({
    authenticity: {
      reasons: ['EXIF camera: Canon EOS R6'],
      status: 'no-guarantee',
    },
    camera: {
      kind: 'camera',
      make: 'Canon',
      model: 'EOS R6',
    },
    captureDate: TAKEN,
    id: SnapshotIdSchema.make(`commons:${pageId}`),
    licence: {
      kind: 'cc-by-sa',
    },
    location: UNKNOWN_LOCATION,
    original: ORIGINAL,
    provider: 'commons',
    setting: NO_SETTING,
    sourceUrl: `https://commons.wikimedia.org/wiki/File:${pageId}.jpg`,
    thumbnail: {
      height: 480,
      url: `https://upload.wikimedia.org/${pageId}.jpg`,
      width: 640,
    },
    title: `Photo ${pageId}`,
    ...overrides,
  });
};
