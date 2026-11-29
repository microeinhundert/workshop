import { assert, describe, it } from '@effect/vitest';
import { Array, Bytes, Option, Tuple } from 'effect';

import { int32, uint16, uint32 } from '#src/features/images/lib/big-endian.ts';
import { gif } from '#src/features/images/lib/gif-images.ts';
import { heic } from '#src/features/images/lib/heic-images.ts';
import { iccProfile } from '#src/features/images/lib/icc-profiles.ts';
import { ico } from '#src/features/images/lib/ico-images.ts';
import { exifOrientation, iccSegments, IPTC_RECORD, jpegSegments, multiPictureIndex, withJpegSegments, XMP_WITH_GPS } from '#src/features/images/lib/jpeg-segments.ts';
import { jpeg2000 } from '#src/features/images/lib/jpeg2000-images.ts';
import { png } from '#src/features/images/lib/png-images.ts';

/**
 * The smallest JPEG skeleton: start of image, start of scan and end of image.
 */
const BARE_JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9);

/**
 * ASCII text of a byte range.
 */
const ascii = (bytes: Uint8Array, start: number, end: number) => {
  return new TextDecoder().decode(bytes.subarray(start, end));
};

/**
 * The big-endian unsigned 32-bit number at an offset.
 */
const readUint32 = (bytes: Uint8Array, offset: number) => {
  return new DataView(bytes.buffer, bytes.byteOffset).getUint32(offset);
};

/**
 * Every chunk of a PNG, by its type and data, in file order.
 */
const pngChunks = (bytes: Uint8Array) => {
  return Array.unfold(8, (offset) => {
    if (offset >= bytes.length) {
      return Option.none();
    }

    const length = readUint32(bytes, offset);

    const chunk = {
      data: bytes.subarray(offset + 8, offset + 8 + length),
      type: ascii(bytes, offset + 4, offset + 8),
    };

    return Option.some(Tuple.make(chunk, offset + 12 + length));
  });
};

/**
 * The type of every chunk of a PNG, in file order.
 */
const pngChunkTypes = (bytes: Uint8Array) => {
  return Array.map(pngChunks(bytes), ({ type }) => {
    return type;
  });
};

/**
 * The compressed image data of a PNG.
 */
const imageData = (bytes: Uint8Array) => {
  const idat = Array.findFirst(pngChunks(bytes), ({ type }) => {
    return type === 'IDAT';
  });

  return Option.getOrThrow(idat).data;
};

describe('Image fixtures', () => {
  describe('Big-endian numbers', () => {
    it('writes the most significant byte first', () => {
      assert.deepStrictEqual(uint16(0x01_02), Uint8Array.of(1, 2));
      assert.deepStrictEqual(uint32(0x01_02_03_04), Uint8Array.of(1, 2, 3, 4));
      assert.deepStrictEqual(int32(-2), Uint8Array.of(255, 255, 255, 254));
    });
  });

  describe('Encoded image fixtures', () => {
    it('decodes each format to bytes that start with its signature', () => {
      assert.strictEqual(ascii(gif(), 0, 6), 'GIF87a');
      assert.strictEqual(ascii(heic(), 4, 12), 'ftypheic');
      assert.deepStrictEqual(ico().subarray(0, 4), Uint8Array.of(0, 0, 1, 0));
      assert.strictEqual(ascii(jpeg2000(), 4, 8), 'jP  ');
    });
  });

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

  describe('ICC profiles', () => {
    it('builds an RGB display profile whose header holds its size and every tag', () => {
      const profile = iccProfile();

      assert.strictEqual(readUint32(profile, 0), profile.length);
      assert.strictEqual(ascii(profile, 12, 20), 'mntrRGB ');
      assert.strictEqual(ascii(profile, 36, 40), 'acsp');
      assert.strictEqual(readUint32(profile, 128), 7);
      assert.strictEqual(profile.length % 4, 0);
    });

    it('adds a filler tag of the requested size and encodes the gamma of its curves', () => {
      const plain = iccProfile();

      const padded = iccProfile({
        filler: 1000,
        gamma: 1.8,
      });

      assert.strictEqual(readUint32(padded, 128), 8);
      assert.isAbove(padded.length, plain.length + 1000);
      assert.include(ascii(padded, 0, padded.length), 'zfil');
      assert.notDeepEqual(padded.subarray(0, 4), plain.subarray(0, 4));
    });
  });

  describe('PNG images', () => {
    it('encodes an opaque RGB image of the requested size', () => {
      const image = png({
        height: 2,
        width: 3,
      });

      assert.deepStrictEqual(pngChunkTypes(image), ['IHDR', 'IDAT', 'IEND']);
      assert.deepStrictEqual([readUint32(image, 16), readUint32(image, 20), image[25]], [3, 2, 2]);
    });

    it('adds an alpha channel and an embedded profile when asked', () => {
      const image = png({
        alpha: 128,
        height: 1,
        icc: iccProfile(),
        width: 1,
      });

      assert.deepStrictEqual(pngChunkTypes(image), ['IHDR', 'iCCP', 'IDAT', 'IEND']);
      assert.strictEqual(image[25], 6);
    });

    it('draws the same noise every time, which compresses far worse than one color', () => {
      const noisy = png({
        height: 32,
        noise: true,
        width: 32,
      });

      const flat = png({
        color: 10,
        height: 32,
        width: 32,
      });

      assert.deepStrictEqual(
        noisy,
        png({
          height: 32,
          noise: true,
          width: 32,
        }),
      );
      assert.isAbove(imageData(noisy).length, imageData(flat).length * 10);
    });
  });
});
