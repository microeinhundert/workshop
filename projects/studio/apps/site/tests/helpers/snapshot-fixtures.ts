import { CaptureDateEvidence } from '@microeinhundert/studio-image-search/shared/model/capture-date.ts';
import { type SnapshotDetail, SnapshotDetailSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { UNKNOWN_LOCATION } from '@microeinhundert/studio-image-search/shared/model/snapshot-location.ts';
import { ProviderStatusSchema, type SnapshotScan } from '@microeinhundert/studio-image-search/shared/model/snapshot-page.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { snapshotWith } from '@microeinhundert/studio-image-search/tests/helpers/snapshots.ts';
import { ByteSize, DateTime, Struct } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * What every Commons snapshot of the examples shares beyond the neutral Commons snapshot of `snapshotWith`: one
 * creator, a licence with its name and address, and a camera whose EXIF shows no editing.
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
} as const satisfies Partial<Snapshot>;

/**
 * A Commons snapshot of {@link COMMONS_PHOTO} whose description states the day it was taken, and that is not located
 * unless it is given a location.
 */
export const commonsSnapshotTakenOn = (pageId: number, date: string, location: Snapshot['location'] = UNKNOWN_LOCATION): Snapshot => {
  return snapshotWith(pageId, {
    ...COMMONS_PHOTO,
    captureDate: CaptureDateEvidence.cases.Known.make({
      date,
      precision: 'day',
      source: 'description',
    }),
    location,
    sourceUrl: `https://commons.wikimedia.org/wiki/File:Photo_${pageId}.jpg`,
    thumbnail: {
      height: 480,
      url: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_${pageId}.jpg/640px-Photo_${pageId}.jpg`,
      width: 640,
    },
  });
};

/**
 * A location supported by the camera's GPS in Berlin.
 */
const BERLIN_GPS: Snapshot['location'] = {
  country: 'DE',
  evidence: 'gps',
  point: {
    lat: 52.5163,
    lon: 13.3777,
  },
};

/**
 * The detail of the Commons snapshot {@link commonsSnapshotTakenOn} describes, as its photograph's page states it.
 */
export const commonsSnapshotDetail = (pageId: number): SnapshotDetail => {
  return SnapshotDetailSchema.make({
    ...Struct.omit(commonsSnapshotTakenOn(pageId, '2025-03-14', BERLIN_GPS), ['thumbnail']),
    attribution: 'Ada Example / Wikimedia Commons',
    description: 'A street in Munich',
    download: {
      bytes: ByteSize.toNumberUnsafe(ByteSize.mebibytes(5)),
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
    setting: {
      reasons: ['Category: Beer gardens'],
      status: 'outdoor',
    },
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
export const CLEAN_SCAN: SnapshotScan = {
  candidates: 1,
  dropped: {
    aspect: 0,
    authenticity: 0,
    camera: 0,
    'capture-date': 0,
    licence: 0,
    location: 0,
    orientation: 0,
    resolution: 0,
    setting: 0,
    unreadable: 0,
  },
  isBudgetSpent: false,
  providers: [
    {
      provider: 'commons',
      status: ProviderStatusSchema.cases.Ok.make({}),
    },
  ],
  requests: 1,
};
