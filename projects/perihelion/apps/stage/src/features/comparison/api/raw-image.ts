import { Effect } from 'effect';
import sharp from 'sharp';

import { ImageUnreadable } from '#src/features/comparison/model/comparison-failures.ts';
import type { ReadImage } from '#src/features/comparison/model/image-difference.ts';
import { rejectionReason } from '#src/features/comparison/model/rejection-reason.ts';

/**
 * Decodes an image file (a capture's PNG) to its pixels in sRGB without alpha, as the eye sees it on the screen, under
 * the name a report and its failures call it by, its path where none is given. Fails with `ImageUnreadable`, giving
 * the name and sharp's reason, where it is no image sharp reads.
 */
export const decodeImage = Effect.fn('decodeImage')(function* (file: string, name: string = file) {
  const { data, info } = yield* Effect.tryPromise({
    catch: (cause) => {
      return ImageUnreadable.make({
        cause,
        message: `${name} could not be read as an image: ${rejectionReason(cause)}`,
      });
    },
    try: () => {
      return sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({
        resolveWithObject: true,
      });
    },
  });

  const read: ReadImage = {
    file: name,
    image: {
      height: info.height,
      pixels: data,
      width: info.width,
    },
  };

  return read;
});
