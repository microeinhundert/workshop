import { Effect } from 'effect';
import type { JpegEncodeOptions } from 'purejsimage/browser';

import type { OpenedImage } from '#src/shared/api/opened-image.ts';

/**
 * Quality of every JPEG Studio sends to the provider; high enough that re-encoding adds no visible loss.
 */
export const UPRIGHT_JPEG_QUALITY = 95;

/**
 * Encoder settings of an upright JPEG: transparent pixels are filled with white before the alpha channel is dropped.
 */
const UPRIGHT_JPEG: JpegEncodeOptions = {
  background: '#ffffff',
  quality: UPRIGHT_JPEG_QUALITY,
};

/**
 * Re-encodes an opened image as an upright JPEG: the EXIF orientation is applied to the pixels, transparency becomes
 * white and the ICC profile is kept unconverted, while every other metadata segment (EXIF, XMP, IPTC) is left out.
 * Returns the bytes with their displayed dimensions; a codec rejection becomes the caller's failure.
 */
export const encodeUprightJpeg = Effect.fnUntraced(function* <Failure>({ image, size }: OpenedImage, failure: (cause: unknown) => Failure) {
  const data = yield* Effect.tryPromise({
    catch: failure,
    try: (signal) => {
      return image.autoOrient().keepIcc().jpeg(UPRIGHT_JPEG).toBuffer({
        signal,
      });
    },
  });

  return {
    ...size,
    data,
  };
});
