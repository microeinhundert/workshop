import { describe, it } from '@effect/vitest';
import { assertInstanceOf, deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Option, String } from 'effect';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { expect, vi } from 'vite-plus/test';

import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { stubClient } from '#tests/helpers/http-client.ts';
import { png } from '#tests/helpers/images.ts';
import { ChatImageSource } from '@/features/drafts/api/chat-image-source';

/**
 * Downloads a chat attachment whose file host serves a copy of the given bytes.
 */
const downloadServing = (bytes: Uint8Array) => {
  return new ChatImageSource(stubClient(vi.fn<typeof fetch>().mockResolvedValue(new Response(new Uint8Array(bytes))))).download(imageFile());
};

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

describe('Chat image decoding', () => {
  it.effect.each([
    ['truncated PNG', truncatedPng],
    ['corrupt pixel data', corruptPixelData],
  ] as const)('rejects a download with %s as an invalid image', ([, data]) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadServing(data()));
      expect(failure.message).toMatch(/valid JPEG or PNG/u);
    });
  });

  it.effect('keeps original uploaded bytes after successful decoding', () => {
    const bytes = png();

    return Effect.gen(function* () {
      deepStrictEqual((yield* downloadServing(bytes)).data, bytes);
    });
  });
});

describe('Uploaded JPEG decoding', () => {
  it.effect('accepts a fully decoded JPEG without re-encoding its uploaded bytes', () => {
    return Effect.gen(function* () {
      const image = yield* Effect.promise(() => {
        return createImageLibrary({ codecs: [pngCodec, jpegCodec] }).open(png());
      });

      const bytes = yield* Effect.promise(() => {
        return image.jpeg().toBuffer();
      });

      deepStrictEqual((yield* downloadServing(bytes)).data, bytes);
    });
  });

  it.effect('rejects a JPEG header with no decodable image payload', () => {
    const bytes = new Uint8Array(25);
    bytes.set([255, 216, 255, 192, 0, 17, 8, 1, 0, 1, 0]);

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(downloadServing(bytes));
      assertInstanceOf(failure, Error);
    });
  });
});
