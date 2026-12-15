import { Array, ByteSize, Match, Option, pipe, Result, String } from 'effect';

import { type ImageFormat, type ImageInfo, imageProblem, type ImageProblem } from '#src/shared/model/image-sides.ts';
import { requireRasterImage } from '#src/shared/model/raster-image.ts';
import { requireSvgImage } from '#src/shared/model/svg-image.ts';

/**
 * The largest image file the host accepts.
 */
const MAX_IMAGE_SIZE = ByteSize.mebibytes(5);

/**
 * The format a file name's extension promises, or none when the host takes no image of that extension.
 */
const formatOfPath = (path: string): Option.Option<ImageFormat> => {
  if (!pipe(path, String.includes('.'))) {
    return Option.none();
  }

  return Match.value(pipe(path, String.split('.'), Array.lastNonEmpty, String.toLowerCase)).pipe(
    Match.whenOr('jpg', 'jpeg', () => {
      return Option.some<ImageFormat>('jpeg');
    }),
    Match.whenOr('png', 'svg', 'webp', (format) => {
      return Option.some<ImageFormat>(format);
    }),
    Match.orElse(() => {
      return Option.none<ImageFormat>();
    }),
  );
};

/**
 * Requires an image file the host shows to have an accepted extension, size and format and square dimensions, and
 * reads what it holds.
 */
export const requireImage = (path: string, bytes: Uint8Array): Result.Result<ImageInfo, ImageProblem> => {
  const format = formatOfPath(path);
  const size = ByteSize.bytes(bytes.length);

  if (Option.isNone(format)) {
    return Result.fail(imageProblem('image_file_format_unsupported', 'must end in .png, .jpg, .jpeg, .webp or .svg'));
  }

  if (ByteSize.isGreaterThan(size, MAX_IMAGE_SIZE)) {
    return Result.fail(imageProblem('image_file_too_large', `must be at most ${ByteSize.format(MAX_IMAGE_SIZE)}, not ${ByteSize.format(size)}`));
  }

  if (format.value !== 'svg') {
    return requireRasterImage(bytes, format.value);
  }

  return requireSvgImage(bytes);
};
