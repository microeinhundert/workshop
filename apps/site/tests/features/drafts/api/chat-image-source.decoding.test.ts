import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@studio/test-kit/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/http-client-stub.ts';
import { png } from '@studio/test-kit/png-images.ts';
import { Effect, Option, String } from 'effect';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';

import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';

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
 * PNG header that declares a 256×256 image but ends before any chunk data.
 */
const truncatedPng = () => {
  const bytes = new Uint8Array(25);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 256);
  view.setUint32(20, 256);

  return bytes;
};

/**
 * Valid PNG whose first compressed pixel byte is flipped.
 */
const corruptPixelData = () => {
  const bytes = png();
  // Latin-1 decodes one character per byte, so string offsets are byte offsets.
  const chunkType = Option.getOrThrow(String.indexOf('IDAT')(new TextDecoder('latin1').decode(bytes)));

  const lengthOffset = chunkType + 4;

  return bytes.with(lengthOffset, new DataView(bytes.buffer).getUint8(lengthOffset) ^ 255);
};

/**
 * JPEG header with no decodable image payload.
 */
const headerOnlyJpeg = () => {
  const bytes = new Uint8Array(25);
  bytes.set([255, 216, 255, 192, 0, 17, 8, 1, 0, 1, 0]);

  return bytes;
};

/**
 * The bundled PNG re-encoded as a decodable JPEG.
 */
const decodableJpeg = Effect.gen(function* () {
  const image = yield* Effect.promise(() => {
    return createImageLibrary({
      codecs: [pngCodec, jpegCodec],
    }).open(png());
  });

  return yield* Effect.promise(() => {
    return image.jpeg().toBuffer();
  });
});

describe('Chat image source decoding', () => {
  it.effect.each([
    {
      data: truncatedPng,
      name: 'truncated PNG',
    },
    {
      data: corruptPixelData,
      name: 'corrupt pixel data',
    },
  ])('rejects a download with $name as an invalid image', ({ data }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadServing(data()));

      assert.match(failure.message, /valid JPEG or PNG/u);
    });
  });

  it.effect('returns a decodable PNG as its uploaded bytes', () => {
    return Effect.gen(function* () {
      const bytes = png();

      const download = yield* downloadServing(bytes);

      assert.deepStrictEqual(download.data, bytes);
    });
  });

  it.effect('returns a decodable JPEG as its uploaded bytes', () => {
    return Effect.gen(function* () {
      const bytes = yield* decodableJpeg;

      const download = yield* downloadServing(bytes);

      assert.deepStrictEqual(download.data, bytes);
    });
  });

  it.effect('rejects a JPEG header with no decodable image payload', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadServing(headerOnlyJpeg()));

      assert.instanceOf(failure, Error);
    });
  });
});
