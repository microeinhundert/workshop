import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Result } from 'effect';

import type { ImageFormat } from '#src/shared/model/image-info.ts';
import { requireRasterImage } from '#src/shared/model/raster-image.ts';
import { pngBytes } from '#tests/helpers/image-bytes.ts';
import { gifBytes, jpegBytes, jpegBytesAfter, problemOf, webpExtendedBytes, webpLosslessBytes, webpLossyBytes, webpUnknownBytes } from '#tests/helpers/raster-bytes.ts';

/**
 * The code of a refused raster image, or an empty text for an accepted one.
 */
const codeOf = (bytes: Uint8Array, expected: ImageFormat) => {
  return Result.match(requireRasterImage(bytes, expected), {
    onFailure: (problem) => {
      return problem.code;
    },
    onSuccess: Function.constant(''),
  });
};

/**
 * A PNG that ends before its header chunk does.
 */
const TRUNCATED_PNG = pngBytes(64, 64).subarray(0, 20);

describe('requireRasterImage', () => {
  it('reads the size of a PNG', () => {
    assert.deepStrictEqual(
      requireRasterImage(pngBytes(100, 100), 'png'),
      Result.succeed({
        format: 'png',
        height: 100,
        width: 100,
      }),
    );
  });

  it('reads the size of a JPEG past an application segment and over its markers', () => {
    assert.deepStrictEqual(
      requireRasterImage(jpegBytes(120, 120), 'jpeg'),
      Result.succeed({
        format: 'jpeg',
        height: 120,
        width: 120,
      }),
    );
    assert.deepStrictEqual(
      requireRasterImage(jpegBytesAfter([0xff, 0xff, 0xd0], 80, 80), 'jpeg'),
      Result.succeed({
        format: 'jpeg',
        height: 80,
        width: 80,
      }),
    );
    assert.deepStrictEqual(
      requireRasterImage(jpegBytesAfter([0xff, 0xd9], 70, 70), 'jpeg'),
      Result.succeed({
        format: 'jpeg',
        height: 70,
        width: 70,
      }),
    );
  });

  it('reads the size of a JPEG past any number of fill bytes and segments without running out of stack', () => {
    const fill = Array.replicate(0xff, 1_000_000);
    const segments = Array.flatten(Array.replicate([0xff, 0xd0], 500_000));

    assert.deepStrictEqual(
      requireRasterImage(jpegBytesAfter(fill, 60, 60), 'jpeg'),
      Result.succeed({
        format: 'jpeg',
        height: 60,
        width: 60,
      }),
    );
    assert.deepStrictEqual(
      requireRasterImage(jpegBytesAfter(segments, 50, 50), 'jpeg'),
      Result.succeed({
        format: 'jpeg',
        height: 50,
        width: 50,
      }),
    );
  });

  it('reads the size of lossy, lossless and extended WebP images', () => {
    assert.deepStrictEqual(
      requireRasterImage(webpLossyBytes(96, 96), 'webp'),
      Result.succeed({
        format: 'webp',
        height: 96,
        width: 96,
      }),
    );
    assert.deepStrictEqual(
      requireRasterImage(webpLosslessBytes(200, 200), 'webp'),
      Result.succeed({
        format: 'webp',
        height: 200,
        width: 200,
      }),
    );
    assert.deepStrictEqual(
      requireRasterImage(webpExtendedBytes(300, 300), 'webp'),
      Result.succeed({
        format: 'webp',
        height: 300,
        width: 300,
      }),
    );
  });

  it('reads an image of any size, square or not', () => {
    assert.strictEqual(codeOf(webpLossyBytes(32, 32), 'webp'), '');
    assert.strictEqual(codeOf(webpLosslessBytes(5000, 5000), 'webp'), '');
    assert.deepStrictEqual(
      requireRasterImage(jpegBytes(64, 48), 'jpeg'),
      Result.succeed({
        format: 'jpeg',
        height: 48,
        width: 64,
      }),
    );
    assert.deepStrictEqual(
      requireRasterImage(webpExtendedBytes(64, 80), 'webp'),
      Result.succeed({
        format: 'webp',
        height: 80,
        width: 64,
      }),
    );
  });

  it('refuses content of another format than the extension names', () => {
    const result = requireRasterImage(pngBytes(64, 64), 'jpeg');

    assert.strictEqual(problemOf(result).code, 'raster_image_extension_content_mismatch');
    assert.strictEqual(problemOf(result).message, 'holds a png image, not the jpeg its extension names');
    assert.strictEqual(codeOf(jpegBytes(64, 64), 'webp'), 'raster_image_extension_content_mismatch');
    assert.strictEqual(codeOf(webpLossyBytes(64, 64), 'png'), 'raster_image_extension_content_mismatch');
  });

  it('refuses bytes of no known format, such as a GIF', () => {
    assert.strictEqual(codeOf(gifBytes(64, 64), 'png'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(new Uint8Array(), 'png'), 'raster_image_decode_failed');
  });

  it('refuses images whose header cannot be decoded', () => {
    assert.strictEqual(codeOf(TRUNCATED_PNG, 'png'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(new Uint8Array([...pngBytes(64, 64).subarray(0, 12), 0x58, 0x58, 0x58, 0x58, ...Array.replicate(0, 8)]), 'png'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(new Uint8Array([0xff, 0xd8, 0xff]), 'jpeg'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(new Uint8Array([0xff, 0xd8, 0x00, 0x00, 0x00, 0x00]), 'jpeg'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00]), 'jpeg'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(webpLossyBytes(64, 64).subarray(0, 29), 'webp'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(webpLosslessBytes(64, 64).subarray(0, 24), 'webp'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(webpExtendedBytes(64, 64).subarray(0, 29), 'webp'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(webpUnknownBytes(), 'webp'), 'raster_image_decode_failed');
  });

  it('refuses a lossy WebP without its start code and a lossless one without its signature', () => {
    const lossy = new Uint8Array(webpLossyBytes(64, 64));
    const lossless = new Uint8Array(webpLosslessBytes(64, 64));

    lossy.set([0, 0, 0], 23);
    lossless.set([0], 20);

    assert.strictEqual(codeOf(lossy, 'webp'), 'raster_image_decode_failed');
    assert.strictEqual(codeOf(lossless, 'webp'), 'raster_image_decode_failed');
  });
});
