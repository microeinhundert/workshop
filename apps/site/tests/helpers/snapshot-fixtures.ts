import { CaptureDateEvidence } from '@studio/image-search/shared/model/capture-date.ts';
import { type SnapshotDetail, SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { type Snapshot, SnapshotSchema } from '@studio/image-search/shared/model/snapshot.ts';
import { DateTime, Struct } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * What every Commons snapshot of the examples shares: a 4000 × 3000 JPEG original by one creator under CC BY-SA 4.0,
 * taken with a camera whose EXIF shows no editing.
 */
const COMMONS_PHOTO = {
  authenticity: {
    reasons: ['EXIF camera: FUJIFILM X100V'],
    status: 'no-guarantee',
  },
  camera: {
    kind: 'camera',
    make: 'FUJIFILM',
    model: 'X100V',
  },
  creator: 'Ada Example',
  licence: {
    kind: 'cc-by-sa',
    name: 'CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0',
  },
  original: {
    height: 3000,
    mediaType: 'image/jpeg',
    width: 4000,
  },
  provider: 'commons',
} satisfies Partial<Snapshot>;

/**
 * A Commons snapshot of {@link COMMONS_PHOTO} whose description states the day it was taken.
 */
export const commonsSnapshotTakenOn = (pageId: number, date: string): Snapshot => {
  return SnapshotSchema.make({
    ...COMMONS_PHOTO,
    captureDate: CaptureDateEvidence.cases.Known.make({
      date,
      precision: 'day',
      source: 'description',
    }),
    id: SnapshotIdSchema.make(`commons:${pageId}`),
    sourceUrl: `https://commons.wikimedia.org/wiki/File:Photo_${pageId}.jpg`,
    thumbnail: {
      height: 480,
      url: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_${pageId}.jpg/640px-Photo_${pageId}.jpg`,
      width: 640,
    },
    title: `Photo ${pageId}`,
  });
};

/**
 * The detail of the Commons snapshot {@link commonsSnapshotTakenOn} describes, as its photograph's page states it.
 */
export const commonsSnapshotDetail = (pageId: number): SnapshotDetail => {
  return SnapshotDetailSchema.make({
    ...Struct.omit(commonsSnapshotTakenOn(pageId, '2025-03-14'), ['thumbnail']),
    attribution: 'Ada Example / Wikimedia Commons',
    description: 'A street in Munich',
    download: {
      bytes: 5_242_880,
      url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_${pageId}.jpg`,
    },
    exif: {
      aperture: 2.8,
      exposureTime: '1/250',
      focalLength: 35,
      iso: 200,
      lens: 'XF23mmF2 R WR',
    },
    preview: {
      height: 1200,
      url: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_${pageId}.jpg/1600px-Photo_${pageId}.jpg`,
      width: 1600,
    },
    restrictions: ['personality'],
    uploadDate: '2025-03-20',
  });
};

/**
 * Sets the test clock to the morning of 28 November 2026 in Berlin, the day the Snapshot Finder's examples count
 * their five-year window from.
 */
export const onSnapshotTestDay = DateTime.makeUnsafe('2026-11-28T10:00:00Z').pipe(DateTime.toEpochMillis, TestClock.setTime);

/**
 * The scan of a gallery page that judged its candidates in one request and dropped none.
 */
export const CLEAN_SCAN = {
  candidates: 1,
  dropped: {
    aspect: 0,
    authenticity: 0,
    camera: 0,
    'capture-date': 0,
    licence: 0,
    orientation: 0,
    resolution: 0,
    unreadable: 0,
  },
  isBudgetSpent: false,
  requests: 1,
};
