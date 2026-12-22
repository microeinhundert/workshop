import { Effect } from 'effect';
import sharp from 'sharp';

import { ImageUnreadable } from '#src/features/comparison/model/comparison-failures.ts';
import type { ReadImage } from '#src/features/comparison/model/image-difference.ts';
import { rejectionReason } from '#src/shared/model/rejection-reason.ts';

/**
 * Decodes an image file (a capture's PNG) to its pixels in sRGB without alpha, as the eye sees it on the screen, beside
 * the file it was read from. Fails with `ImageUnreadable`, naming the file and sharp's reason, where it is no image
 * sharp reads.
 */
export const readImage = Effect.fn('readImage')(function* (file: string) {
  const { data, info } = yield* Effect.tryPromise({
    catch: (cause) => {
      return ImageUnreadable.make({
        message: `${file} could not be read as an image: ${rejectionReason(cause)}`,
      });
    },
    try: () => {
      return sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({
        resolveWithObject: true,
      });
    },
  });

  const read: ReadImage = {
    file,
    image: {
      height: info.height,
      pixels: data,
      width: info.width,
    },
  };

  return read;
});
