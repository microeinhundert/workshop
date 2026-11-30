import { assert, describe, it } from '@effect/vitest';
import { CaptureDateEvidence } from '@studio/image-search/shared/model/capture-date.ts';
import { SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { Array, Function, Option, Struct } from 'effect';

import { attributionLabel, cameraLabel, detailSections, downloadLabel, exposureLabel, formatLabel, orientationLabel } from '#src/features/snapshots/model/snapshot-detail-facts.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The detail the examples read.
 */
const DETAIL = commonsSnapshotDetail(7);

/**
 * A detail of a photograph the provider states almost nothing about.
 */
const BARE = SnapshotDetailSchema.make({
  ...Struct.omit(DETAIL, ['attribution', 'creator', 'description', 'download', 'uploadDate']),
  authenticity: {
    reasons: [],
    status: 'unknown',
  },
  camera: {
    kind: 'unknown',
  },
  captureDate: CaptureDateEvidence.cases.Unknown.make({}),
  exif: {},
  licence: {
    kind: 'unknown',
  },
  location: {
    evidence: 'unknown',
  },
  restrictions: [],
  setting: {
    reasons: [],
    status: 'unknown',
  },
});

/**
 * The value of a detail's fact by its label, whichever section holds it.
 */
const valueOf = (detail: typeof DETAIL, label: string) => {
  return Array.findFirst(
    Array.flatMap(detailSections(detail), (section) => {
      return section.rows;
    }),
    (row) => {
      return row.label === label;
    },
  ).pipe(
    Option.map((found) => {
      return found.value;
    }),
    Option.getOrElse(Function.constant('missing')),
  );
};

describe('Snapshot detail facts', () => {
  it('reads the original’s size, orientation and format', () => {
    assert.deepStrictEqual([valueOf(DETAIL, 'Dimensions'), valueOf(DETAIL, 'Orientation'), valueOf(DETAIL, 'Format')], ['4000 × 3000 · 12 MP', 'Landscape', 'JPEG']);
  });

  it('reads the capture date with the evidence that backs it', () => {
    assert.deepStrictEqual([valueOf(DETAIL, 'Capture date'), valueOf(DETAIL, 'Capture evidence')], ['March 14, 2025', 'Stated on the photograph’s description page']);
  });

  it('reads the upload date apart from the capture date, with its evidence', () => {
    assert.deepStrictEqual([valueOf(DETAIL, 'Upload date'), valueOf(DETAIL, 'Upload evidence')], ['March 20, 2025', 'Upload time of the file at the provider, never a capture date']);
  });

  it('reads sources that disagree on the capture date as unclear', () => {
    const conflicting = SnapshotDetailSchema.make({
      ...DETAIL,
      captureDate: CaptureDateEvidence.cases.Conflicting.make({
        dates: ['2022', '2019'],
      }),
    });

    assert.deepStrictEqual([valueOf(conflicting, 'Capture date'), valueOf(conflicting, 'Capture evidence')], ['Unclear: 2022 or 2019', 'The description and the camera state different dates']);
  });

  it('reads the camera, lens and exposure without serial numbers', () => {
    assert.deepStrictEqual([valueOf(DETAIL, 'Camera'), valueOf(DETAIL, 'Lens'), valueOf(DETAIL, 'Exposure')], ['FUJIFILM X100V', 'XF23mmF2 R WR', 'ƒ/2.8 · 1/250 s · 35 mm · ISO 200']);
  });

  it('reads the creator, the licence with its conditions and the attribution', () => {
    assert.deepStrictEqual(
      [valueOf(DETAIL, 'Creator'), valueOf(DETAIL, 'Licence'), valueOf(DETAIL, 'Conditions'), valueOf(DETAIL, 'Attribution'), valueOf(DETAIL, 'Restrictions')],
      ['Ada Example', 'CC BY-SA 4.0', 'Credit the creator · Share alike', 'Ada Example / Wikimedia Commons', 'personality'],
    );
  });

  it('reads the download variant by its format and size', () => {
    assert.strictEqual(downloadLabel(DETAIL), 'Original JPEG · 5.2 MB');
  });

  it('reads the authenticity assessment with each reason', () => {
    const reasons = Array.filter(
      Array.flatMap(detailSections(DETAIL), (section) => {
        return section.rows;
      }),
      (row) => {
        return row.label === 'Reason';
      },
    );

    assert.deepStrictEqual([valueOf(DETAIL, 'Assessment'), Array.length(reasons)], ['No authenticity guarantee', 1]);
  });

  it('reads the country, the evidence class, the coordinates and the setting of a located photograph', () => {
    assert.deepStrictEqual([valueOf(DETAIL, 'Location'), valueOf(DETAIL, 'Location evidence'), valueOf(DETAIL, 'Coordinates'), valueOf(DETAIL, 'Setting')], ['Germany', 'GPS-supported', '52.5163, 13.3777', 'Outdoors · Category: Beer gardens']);
  });

  it('reads the place before the country when the location names one', () => {
    const placed = SnapshotDetailSchema.make({
      ...DETAIL,
      location: {
        country: 'DE',
        evidence: 'inferred',
        place: 'hamburg',
      },
    });

    assert.deepStrictEqual([valueOf(placed, 'Location'), valueOf(placed, 'Location evidence'), valueOf(placed, 'Coordinates')], ['Hamburg, Germany', 'Inferred', 'unknown']);
  });

  it.each<{
    readonly label: string;
  }>([
    {
      label: 'Capture date',
    },
    {
      label: 'Capture evidence',
    },
    {
      label: 'Upload date',
    },
    {
      label: 'Upload evidence',
    },
    {
      label: 'Camera',
    },
    {
      label: 'Lens',
    },
    {
      label: 'Exposure',
    },
    {
      label: 'Creator',
    },
    {
      label: 'Attribution',
    },
    {
      label: 'Download',
    },
    {
      label: 'Location',
    },
    {
      label: 'Location evidence',
    },
    {
      label: 'Coordinates',
    },
    {
      label: 'Setting',
    },
  ])('reads a missing $label as unknown', ({ label }) => {
    assert.strictEqual(valueOf(BARE, label), 'unknown');
  });

  it('reads no restrictions as none stated', () => {
    assert.strictEqual(valueOf(BARE, 'Restrictions'), 'none stated');
  });

  it('builds the credit line from the title, the creator and the licence when the provider gives no attribution', () => {
    const credited = SnapshotDetailSchema.make(Struct.omit(DETAIL, ['attribution']));

    assert.strictEqual(attributionLabel(credited), '“Photo 7” by Ada Example, CC BY-SA 4.0');
  });

  it.each([
    {
      expected: 'Portrait',
      size: {
        height: 4,
        width: 3,
      },
    },
    {
      expected: 'Square',
      size: {
        height: 3,
        width: 3,
      },
    },
  ])('reads a $size.width by $size.height original as $expected', ({ expected, size }) => {
    assert.strictEqual(orientationLabel(size), expected);
  });

  it('reads a camera with only a model by that model', () => {
    assert.strictEqual(
      cameraLabel({
        kind: 'unknown',
        model: 'NX1',
      }),
      'NX1',
    );
  });

  it('reads an exposure with only an ISO speed', () => {
    assert.strictEqual(
      exposureLabel({
        iso: 800,
      }),
      'ISO 800',
    );
  });

  it('reads a download without a size by its format alone', () => {
    const sizeless = SnapshotDetailSchema.make({
      ...DETAIL,
      download: {
        url: 'https://upload.wikimedia.org/a.jpg',
      },
    });

    assert.strictEqual(downloadLabel(sizeless), 'Original JPEG');
  });

  it('reads a media type without a subtype as unknown', () => {
    assert.strictEqual(formatLabel(''), 'unknown');
  });
});
