import { Effect } from 'effect';
import type { Image } from 'purejsimage/browser';

import { codecCall } from '#tests/helpers/codec-call.ts';
import { openImage } from '#tests/helpers/image-inspection.ts';

/**
 * One image format a test re-encodes a fixture into: its name and the pipeline step that encodes it.
 */
export interface ImageFormat {
  readonly encode: (image: Image) => Image;
  readonly name: string;
}

/**
 * WebP, the format browsers and Android phones share images in.
 */
export const WEBP: ImageFormat = {
  encode: (image) => {
    return image.webp();
  },
  name: 'WebP',
};

/**
 * Every format besides JPEG and PNG that purejsimage encodes losslessly or near it for an 8-bit RGB fixture.
 */
export const ENCODABLE_FORMATS: readonly ImageFormat[] = [
  {
    encode: (image) => {
      return image.avif();
    },
    name: 'AVIF',
  },
  {
    encode: (image) => {
      return image.bmp();
    },
    name: 'BMP',
  },
  {
    encode: (image) => {
      return image.netpbm();
    },
    name: 'Netpbm',
  },
  {
    encode: (image) => {
      return image.qoi();
    },
    name: 'QOI',
  },
  {
    encode: (image) => {
      return image.tga();
    },
    name: 'TGA',
  },
  {
    encode: (image) => {
      return image.tiff();
    },
    name: 'TIFF',
  },
  WEBP,
];

/**
 * The image re-encoded in the given format.
 */
export const encodedAs = Effect.fn('encodedAs')(function* (bytes: Uint8Array, { encode }: ImageFormat) {
  const image = yield* openImage(bytes);

  return yield* codecCall(() => {
    return encode(image).toBuffer();
  });
});
