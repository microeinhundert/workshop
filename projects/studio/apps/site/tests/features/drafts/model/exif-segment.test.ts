import { assert, describe, it } from '@effect/vitest';
import { exifOrientation, withJpegSegments } from '@microeinhundert/test-kit/features/images/lib/jpeg-segments.ts';
import { Bytes } from 'effect';

import { hasExifSegment } from '#src/features/drafts/model/exif-segment.ts';

/**
 * The start-of-image marker and an empty start-of-scan segment, the shortest JPEG header.
 */
const BARE_JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xda, 0, 2);

/**
 * Two fill bytes, which may precede any JPEG marker.
 */
const FILL_BYTES = Uint8Array.of(0xff, 0xff);

describe('JPEG EXIF segments', () => {
  it('finds an EXIF segment', () => {
    const jpeg = withJpegSegments(BARE_JPEG, [exifOrientation(6)]);

    assert.isTrue(hasExifSegment(jpeg));
  });

  it('finds an EXIF segment behind fill bytes', () => {
    const jpeg = withJpegSegments(BARE_JPEG, [exifOrientation(6)]);
    const padded = Bytes.concat([jpeg.subarray(0, 2), FILL_BYTES, jpeg.subarray(2)]);

    assert.isTrue(hasExifSegment(padded));
  });

  it('finds no EXIF segment in a JPEG without one', () => {
    assert.isFalse(hasExifSegment(BARE_JPEG));
  });
});
