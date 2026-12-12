import { Effect } from 'effect';
import type { JpegEncodeOptions } from 'purejsimage/browser';

import type { OpenedImage } from '#src/shared/api/opened-image.ts';
import type { Dimensions } from '#src/shared/model/images.ts';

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
export const uprightPipeline = ({ image, keepsMetadata }: OpenedImage) => {
  const upright = image.autoOrient();

  if (!keepsMetadata) {
    return upright;
  }

  return upright.keepIcc();
};

/**
 * The upright pipeline scaled to the given displayed size with a Lanczos kernel, or left at its own size when the two
 * match.
 */
const sizedPipeline = (opened: OpenedImage, size: Dimensions) => {
  const upright = uprightPipeline(opened);

  if (size.width === opened.size.width && size.height === opened.size.height) {
    return upright;
  }

  return upright.resize({
    fit: 'fill',
    height: size.height,
    kernel: 'lanczos3',
    width: size.width,
  });
};

/**
 * Re-encodes an opened image as an upright JPEG of the given displayed size: the EXIF orientation is applied to the
 * pixels, the image is scaled when the size differs from its own, transparency becomes white and an embedded ICC
 * profile is kept unconverted, while every other metadata segment (EXIF, XMP, IPTC) is left out. Returns the bytes with
 * their dimensions; a codec rejection becomes the caller's failure.
 */
export const encodeUprightJpeg = Effect.fnUntraced(function* <Failure>(opened: OpenedImage, size: Dimensions, failure: (cause: unknown) => Failure) {
  const data = yield* Effect.tryPromise({
    catch: failure,
    try: (signal) => {
      return sizedPipeline(opened, size).jpeg(UPRIGHT_JPEG).toBuffer({
        signal,
      });
    },
  });

  return {
    ...size,
    data,
  };
});
