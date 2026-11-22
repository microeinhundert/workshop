import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@studio/test-kit/fetch-stub.ts';
import { heic } from '@studio/test-kit/heic-images.ts';
import { stubClient } from '@studio/test-kit/http-client-stub.ts';
import { multiPictureIndex, withJpegSegments } from '@studio/test-kit/jpeg-segments.ts';
import { png } from '@studio/test-kit/png-images.ts';
import { Bytes, Effect } from 'effect';

import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { ENCODABLE_FORMATS, encodedAs, WEBP } from '#tests/helpers/image-formats.ts';
import { dimensionsOf, jpegOf } from '#tests/helpers/image-inspection.ts';

/**
 * The message of an image outside the size limits.
 */
const SIZE_LIMIT_MESSAGE = 'Images must be at least 256×256 and at most 16 megapixels';

/**
 * Downloads a chat attachment whose file host serves a copy of the given bytes.
 */
const downloadServing = Effect.fnUntraced(function* (bytes: Uint8Array) {
  const fetch = respondWith(() => {
    return new Response(new Uint8Array(bytes));
  });

  const client = yield* stubClient(fetch.run);

  return yield* new ChatImageSource(client).download(imageFile());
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

  it.effect('stores a HEIC photo as a JPEG of its dimensions', () => {
    return Effect.gen(function* () {
      const download = yield* downloadServing(heic());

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

  it.effect('rejects an image over 16 megapixels with the size limits', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadServing(twentyMegapixelBitmap()));

      assert.strictEqual(failure.message, SIZE_LIMIT_MESSAGE);
    });
  });
});
