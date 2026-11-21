import { Effect, Result } from 'effect';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';

import { imageDimensions } from '#src/features/drafts/model/image-header.ts';

/**
 * Image codecs that decode every format the renderer accepts.
 */
const CODECS = createImageLibrary({
  codecs: [pngCodec, jpegCodec, webpCodec],
});

/**
 * Width and height of an encoded JPEG or PNG.
 */
export const dimensionsOf = (bytes: Uint8Array) => {
  return Result.getOrThrow(imageDimensions(bytes, 'image/jpeg'));
};

/**
 * Decodes an encoded image for inspection or re-encoding.
 */
export const openImage = (bytes: Uint8Array) => {
  return Effect.promise(() => {
    return CODECS.open(bytes);
  });
};

/**
 * Metadata of an encoded image, such as its dimensions and alpha channel.
 */
export const metadataOf = Effect.fn('metadataOf')(function* (bytes: Uint8Array) {
  const image = yield* openImage(bytes);

  return yield* Effect.promise(() => {
    return image.metadata();
  });
});
