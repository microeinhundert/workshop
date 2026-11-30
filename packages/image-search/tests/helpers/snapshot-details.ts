import { Struct } from 'effect';

import { type SnapshotDetail, SnapshotDetailSchema } from '#src/shared/model/snapshot-detail.ts';
import { snapshotWith } from '#tests/helpers/snapshots.ts';

/**
 * The address of the Commons original every detail fixture offers.
 */
export const ORIGINAL_URL = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_1.jpg';

/**
 * The address of the Commons preview every detail fixture shows.
 */
export const PREVIEW_URL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_1.jpg/1600px-Photo_1.jpg';

/**
 * A Commons photograph's detail that may be downloaded in full: a commercial licence, no restrictions, a 2 MB JPEG
 * original on the Commons upload host and a 1600 pixel preview; `overrides` replace its fields.
 */
export const detailWith = (overrides: Partial<SnapshotDetail> = {}): SnapshotDetail => {
  return SnapshotDetailSchema.make({
    ...Struct.omit(
      snapshotWith(1, {
        creator: 'Ada Example',
      }),
      ['thumbnail'],
    ),
    attribution: 'Photo 1 by Ada Example, CC BY-SA 4.0',
    download: {
      bytes: 2_000_000,
      url: ORIGINAL_URL,
    },
    exif: {},
    licence: {
      kind: 'cc-by-sa',
      name: 'CC BY-SA 4.0',
      url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
    preview: {
      height: 1200,
      url: PREVIEW_URL,
      width: 1600,
    },
    restrictions: [],
    ...overrides,
  });
};

/**
 * The same detail of a photograph whose provider names no original.
 */
export const detailWithoutOriginal = (): SnapshotDetail => {
  return Struct.omit(detailWith(), ['download']);
};
