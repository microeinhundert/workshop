import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit';
import { animatedGif, exifOrientation, gif, heic, ico, jpeg2000, multiPictureIndex, png, withJpegSegments } from '@microeinhundert/test-kit/images';
import { Bytes, Effect } from 'effect';

import type { ImageSize } from '#src/features/drafts/model/image-header.ts';
import { chatImageSourceOver } from '#tests/helpers/chat-image-source.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { ENCODABLE_FORMATS, encodedAs, WEBP } from '#tests/helpers/image-formats.ts';
import { dimensionsOf, jpegOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';

/**
 * The message of an image outside the size limits.
 */
const SIZE_LIMIT_MESSAGE = 'Images must be at least 256×256 and at most 64 megapixels';

/**
 * An image fixture saved by another encoder and the dimensions it holds.
 */
interface SavedImage {
  readonly bytes: () => Uint8Array;
  readonly dimensions: ImageSize;
  readonly name: string;
}

/**
 * Images in formats purejsimage cannot encode, saved by macOS `sips` from a flat gray image, with their dimensions.
 */
const SAVED_IMAGES: readonly SavedImage[] = [
  {
    bytes: heic,
    dimensions: [512, 384],
    name: 'HEIC',
  },
  {
    bytes: gif,
    dimensions: [512, 384],
    name: 'GIF',
  },
  {
    bytes: jpeg2000,
    dimensions: [512, 384],
    name: 'JPEG 2000',
  },
  {
    bytes: ico,
    dimensions: [256, 256],
    name: 'ICO',
  },
];

/**
 * Downloads a chat attachment whose file host serves a copy of the given bytes.
 */
const downloadServing = Effect.fnUntraced(function* (bytes: Uint8Array) {
  const fetch = respondWith(() => {
    return new Response(new Uint8Array(bytes));
  });

  const source = yield* chatImageSourceOver(fetch.run);

  return yield* source.download({
    file: imageFile(),
  });
});

/**
 * A black bitmap of the given size in binary Netpbm, one bit per pixel: 20 megapixels take 2.5 MB.
 */
const blackBitmap = (width: number, height: number) => {
  return Bytes.concat([new TextEncoder().encode(`P4\n${width} ${height}\n`), new Uint8Array((width / 8) * height)]);
};

describe(
  'Chat image source formats',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('stores a phone JPEG whose multi-picture index lists a second image with its primary image’s dimensions', () => {
      return Effect.gen(function* () {
        const jpeg = yield* jpegOf(png(), 90);

        const download = yield* downloadServing(withJpegSegments(jpeg, [multiPictureIndex(2)]));

        assert.deepStrictEqual(dimensionsOf(download.data), [512, 384]);
      });
    });

    it.effect.each(ENCODABLE_FORMATS)('stores a $name image as a JPEG of its dimensions', (format) => {
      return Effect.gen(function* () {
        const encoded = yield* encodedAs(png(), format);

        const download = yield* downloadServing(encoded);

        assert.strictEqual(download.mime, 'image/jpeg');
        assert.deepStrictEqual(dimensionsOf(download.data), [512, 384]);
      });
    });

    it.effect.each(SAVED_IMAGES)('stores a $name image as a JPEG of its dimensions', ({ bytes, dimensions }) => {
      return Effect.gen(function* () {
        const download = yield* downloadServing(bytes());

        assert.strictEqual(download.mime, 'image/jpeg');
        assert.deepStrictEqual(dimensionsOf(download.data), dimensions);
      });
    });

    it.effect('stores the first frame of an animated GIF as a JPEG of its dimensions', () => {
      return Effect.gen(function* () {
        const download = yield* downloadServing(animatedGif(gif()));

        assert.strictEqual(download.mime, 'image/jpeg');
        assert.deepStrictEqual(dimensionsOf(download.data), [512, 384]);
      });
    });

    it.effect('rejects a WebP image narrower than 256 pixels with the size limits', () => {
      return Effect.gen(function* () {
        const narrow = yield* encodedAs(
          png({
            width: 128,
          }),
          WEBP,
        );

        const failure = yield* Effect.flip(downloadServing(narrow));

        assert.strictEqual(failure.message, SIZE_LIMIT_MESSAGE);
      });
    });

    it.effect('stores a 24-megapixel RGB photo shrunk to at most 16 megapixels in its aspect ratio', () => {
      return Effect.gen(function* () {
        const download = yield* downloadServing(
          png({
            height: 4000,
            width: 6000,
          }),
        );

        assert.deepStrictEqual(dimensionsOf(download.data), [4898, 3265]);
      });
    });

    it.effect('stores a 20-megapixel bitmap shrunk to at most 16 megapixels in its aspect ratio', () => {
      return Effect.gen(function* () {
        const download = yield* downloadServing(blackBitmap(5000, 4000));

        assert.deepStrictEqual(dimensionsOf(download.data), [4472, 3577]);
      });
    });

    it.effect('stores a rotated 24-megapixel JPEG upright and shrunk to at most 16 megapixels', () => {
      return Effect.gen(function* () {
        const jpeg = yield* jpegOf(
          png({
            height: 4000,
            width: 6000,
          }),
          90,
        );

        const download = yield* downloadServing(withJpegSegments(jpeg, [exifOrientation(6)]));

        assert.deepStrictEqual(dimensionsOf(download.data), [3265, 4897]);
      });
    });

    it.effect('stores a 16-megapixel bitmap at its own size', () => {
      return Effect.gen(function* () {
        const download = yield* downloadServing(blackBitmap(4000, 4000));

        assert.deepStrictEqual(dimensionsOf(download.data), [4000, 4000]);
      });
    });

    it.effect('rejects an image over 64 megapixels with the size limits', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(downloadServing(blackBitmap(10_000, 7000)));

        assert.strictEqual(failure.message, SIZE_LIMIT_MESSAGE);
      });
    });
  },
);
