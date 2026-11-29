import { assert, describe, it } from '@effect/vitest';
import { Array, Bytes } from 'effect';

import { iccProfile } from '#src/features/images/lib/icc-profiles.ts';
import { exifOrientation, iccSegments, IPTC_RECORD, jpegSegments, multiPictureIndex, withJpegSegments, XMP_WITH_GPS } from '#src/features/images/lib/jpeg-segments.ts';
import { ascii } from '#tests/helpers/image-bytes.ts';

/**
 * The smallest JPEG skeleton: start of image, start of scan and end of image.
 */
const BARE_JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9);

describe('JPEG segments', () => {
  it('inserts segments after the start of image and reads them back in order', () => {
    const segments = [exifOrientation(6), XMP_WITH_GPS, IPTC_RECORD, multiPictureIndex(2)];

    const jpeg = withJpegSegments(BARE_JPEG, segments);

    assert.deepStrictEqual(jpegSegments(jpeg), segments);
    assert.deepStrictEqual(jpeg.subarray(0, 4), Uint8Array.of(0xff, 0xd8, 0xff, 0xe1));
  });

  it('writes the orientation and the image count into their IFD entries', () => {
    assert.strictEqual(ascii(exifOrientation(6).payload, 0, 4), 'Exif');
    assert.strictEqual(exifOrientation(6).payload.at(-7), 6);
    assert.strictEqual(ascii(multiPictureIndex(2).payload, 0, 3), 'MPF');
    assert.strictEqual(multiPictureIndex(2).payload.at(-5), 2);
  });

  it('finds no segments in bytes that are not a JPEG or end before one', () => {
    assert.deepStrictEqual(jpegSegments(Uint8Array.of(0, 0, 0, 0)), []);
    assert.deepStrictEqual(jpegSegments(Uint8Array.of(0xff, 0xd8, 0xff)), []);
  });

  it('splits an ICC profile into numbered slices that join back to the profile', () => {
    const profile = iccProfile({
      filler: 70_000,
    });

    const segments = iccSegments(profile);

    assert.deepStrictEqual(
      Array.map(segments, ({ payload }) => {
        return [ascii(payload, 0, 11), payload[12], payload[13]];
      }),
      [
        ['ICC_PROFILE', 1, 2],
        ['ICC_PROFILE', 2, 2],
      ],
    );
    assert.deepStrictEqual(
      Bytes.concat(
        Array.map(segments, ({ payload }) => {
          return payload.subarray(14);
        }),
      ),
      profile,
    );
  });
});
