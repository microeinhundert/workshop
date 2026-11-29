import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { animatedGif } from '@studio/test-kit/features/images/lib/gif-animation.ts';
import { gif } from '@studio/test-kit/features/images/lib/gif-images.ts';
import { heic } from '@studio/test-kit/features/images/lib/heic-images.ts';
import { ico } from '@studio/test-kit/features/images/lib/ico-images.ts';
import { multiPictureIndex, withJpegSegments } from '@studio/test-kit/features/images/lib/jpeg-segments.ts';
import { jpeg2000 } from '@studio/test-kit/features/images/lib/jpeg2000-images.ts';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Bytes, Effect } from 'effect';

import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import type { ImageSize } from '#src/features/drafts/model/image-header.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { ENCODABLE_FORMATS, encodedAs, WEBP } from '#tests/helpers/image-formats.ts';
import { dimensionsOf, jpegOf } from '#tests/helpers/image-inspection.ts';

/**
 * The message of an image outside the size limits.
 */
const SIZE_LIMIT_MESSAGE = 'Images must be at least 256×256 and at most 16 megapixels';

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

  const client = yield* stubClient(fetch.run);
  const permit = yield* CodecPermit.make;

  return yield* new ChatImageSource(client, permit).download({
    file: imageFile(),
  });
});

/**
 * A black 5000×4000 bitmap, 20 megapixels in 2.5 MB of binary Netpbm.
 */
const twentyMegapixelBitmap = () => {
  return Bytes.concat([new TextEncoder().encode('P4\n5000 4000\n'), new Uint8Array((5000 / 8) * 4000)]);
};

describe('Chat image source formats', () => {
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

  it.effect('rejects a 24-megapixel RGB photo with the size limits', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        downloadServing(
          png({
            height: 4000,
            width: 6000,
          }),
        ),
      );

      assert.strictEqual(failure.message, SIZE_LIMIT_MESSAGE);
    });
  });

  it.effect('rejects an image over 16 megapixels with the size limits', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadServing(twentyMegapixelBitmap()));

      assert.strictEqual(failure.message, SIZE_LIMIT_MESSAGE);
    });
  });
});
