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
 * The image's pipeline with its EXIF orientation applied, keeping the ICC profile the source embeds when its codec can
 * preserve one; the BMP, Netpbm, QOI, TGA, GIF and other codecs without metadata preservation keep none.
 */
const uprightPipeline = ({ image, keepsMetadata }: OpenedImage) => {
  const upright = image.autoOrient();

  if (!keepsMetadata) {
    return upright;
  }

  return upright.keepIcc();
};

/**
 * Re-encodes an opened image as an upright JPEG: the EXIF orientation is applied to the pixels, transparency becomes
 * white and an embedded ICC profile is kept unconverted, while every other metadata segment (EXIF, XMP, IPTC) is left
 * out. Returns the bytes with their displayed dimensions; a codec rejection becomes the caller's failure.
 */
export const encodeUprightJpeg = Effect.fnUntraced(function* <Failure>(opened: OpenedImage, failure: (cause: unknown) => Failure) {
  const data = yield* Effect.tryPromise({
    catch: failure,
    try: (signal) => {
      return uprightPipeline(opened).jpeg(UPRIGHT_JPEG).toBuffer({
        signal,
      });
    },
  });

  return {
    ...opened.size,
    data,
  };
});
