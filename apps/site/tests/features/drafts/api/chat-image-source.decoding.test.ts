import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Effect, Option, pipe, String } from 'effect';

import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { jpegOf } from '#tests/helpers/image-inspection.ts';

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
  const chunkType = pipe(new TextDecoder('latin1').decode(bytes), String.indexOf('IDAT'), Option.getOrThrow);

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

      assert.strictEqual(failure.message, 'Use a complete, valid still image.');
    });
  });

  it.effect('accepts a decodable PNG', () => {
    return Effect.gen(function* () {
      const download = yield* downloadServing(png());

      assert.strictEqual(download.mime, 'image/jpeg');
    });
  });

  it.effect('accepts a decodable JPEG', () => {
    return Effect.gen(function* () {
      const jpeg = yield* jpegOf(png(), 90);

      const download = yield* downloadServing(jpeg);

      assert.strictEqual(download.mime, 'image/jpeg');
    });
  });

  it.effect('rejects a JPEG header with no decodable image payload', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadServing(headerOnlyJpeg()));

      assert.instanceOf(failure, Error);
    });
  });
});
