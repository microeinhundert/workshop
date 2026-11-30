import { pipe, String } from 'effect';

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

/**
 * The Openverse id of the numbered photograph: a UUID whose last group is the number.
 */
export const openverseIdOf = (number: number) => {
  return SnapshotIdSchema.make(`openverse:00000000-0000-4000-8000-${pipe(`${number}`, String.padStart(12, '0'))}`);
};

/**
 * An Openverse snapshot of a numbered photograph: no capture date, camera or authenticity evidence, as Openverse gives
 * none, under a commercial licence with a 4000 by 3000 original; `overrides` replace its fields.
 */
export const openverseSnapshotWith = (number: number, overrides: Partial<Snapshot> = {}): Snapshot => {
  return SnapshotSchema.make({
    authenticity: {
      reasons: [],
      status: 'unknown',
    },
    camera: {
      kind: 'unknown',
    },
    captureDate: CaptureDateEvidence.cases.Unknown.make({}),
    id: openverseIdOf(number),
    licence: {
      kind: 'cc-by',
    },
    location: UNKNOWN_LOCATION,
    original: ORIGINAL,
    provider: 'openverse',
    setting: NO_SETTING,
    sourceUrl: `https://www.flickr.com/photos/example/${number}`,
    thumbnail: {
      height: 450,
      url: `https://api.openverse.org/v1/images/${number}/thumb/`,
      width: 600,
    },
    title: `Openverse photo ${number}`,
    ...overrides,
  });
};
