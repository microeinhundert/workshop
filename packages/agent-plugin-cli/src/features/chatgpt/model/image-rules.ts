import { Array, ByteSize, Match, Option, pipe, Result, String } from 'effect';

import { type ImageFormat, type ImageInfo, imageProblem, type ImageProblem } from '#src/shared/model/image-info.ts';
import { requireRasterImage } from '#src/shared/model/raster-image.ts';
import { requireSvgImage } from '#src/shared/model/svg-image.ts';

/**
 * The largest image file ChatGPT accepts.
 */
const MAX_IMAGE_SIZE = ByteSize.mebibytes(5);

/**
 * The smallest side of an image, in pixels.
 */
const MIN_SIDE = 48;

/**
 * The largest side of a raster image, in pixels.
 */
const MAX_RASTER_SIDE = 4096;

/**
 * The format a file name's extension promises, or none when ChatGPT takes no image of that extension.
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
 * ChatGPT's code for an image that is not square.
 */
const notSquareCode = (format: ImageFormat) => {
  if (format !== 'svg') {
    return 'raster_image_not_square';
  }

  return 'svg_dimensions_not_square';
};

/**
 * The prefix of ChatGPT's codes for the dimensions of an image.
 */
const dimensionsCode = (format: ImageFormat) => {
  if (format !== 'svg') {
    return 'raster_image_dimensions';
  }

  return 'svg_dimensions';
};

/**
 * Requires an image's sides to be within ChatGPT's limits: square,
 * at least 48 pixels and, for a raster image, at most 4096.
 */
const requireSides = (info: ImageInfo): Result.Result<ImageInfo, ImageProblem> => {
  const { format, height, width } = info;
  const found = `${width}x${height}`;

  if (width !== height) {
    return Result.fail(imageProblem(notSquareCode(format), `must be square, not ${found}`));
  }

  if (width < MIN_SIDE) {
    return Result.fail(imageProblem(`${dimensionsCode(format)}_too_small`, `must be at least ${MIN_SIDE}x${MIN_SIDE}, not ${found}`));
  }

  if (format !== 'svg' && width > MAX_RASTER_SIDE) {
    return Result.fail(imageProblem(`${dimensionsCode(format)}_too_large`, `must be at most ${MAX_RASTER_SIDE}x${MAX_RASTER_SIDE}, not ${found}`));
  }

  return Result.succeed(info);
};

/**
 * Requires an image file to be readable as the format its name promises.
 */
const requireReadableImage = (format: ImageFormat, bytes: Uint8Array) => {
  if (format !== 'svg') {
    return requireRasterImage(bytes, format);
  }

  return requireSvgImage(bytes);
};

/**
 * Requires an image file ChatGPT shows to have an accepted extension,
 * size and format and sides within its limits, and reads what it holds.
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

  return Result.flatMap(requireReadableImage(format.value, bytes), requireSides);
};
