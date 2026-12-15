import { Result } from 'effect';

/**
 * The image formats the host accepts.
 */
export type ImageFormat = 'jpeg' | 'png' | 'svg' | 'webp';

/**
 * A size in pixels (SVG user units).
 */
export interface Sides {
  readonly height: number;
  readonly width: number;
}

/**
 * What an image file holds: its format and its size in pixels (SVG user units).
 */
export interface ImageInfo extends Sides {
  readonly format: ImageFormat;
}

/**
 * Why an image is refused: the host's code and a sentence a person can act on.
 */
export interface ImageProblem {
  readonly code: string;
  readonly message: string;
}

/**
 * The kind of image a side check names in its codes.
 */
type ImageKind = 'raster_image' | 'svg';

/**
 * The smallest side of an image, in pixels.
 */
const MIN_SIDE = 48;

/**
 * The largest side of a raster image, in pixels.
 */
const MAX_RASTER_SIDE = 4096;

/**
 * A problem with the host's code.
 */
export const imageProblem = (code: string, message: string): ImageProblem => {
  return {
    code,
    message,
  };
};

/**
 * The code for a non-square image of a kind.
 */
const notSquareCode = (kind: ImageKind) => {
  if (kind !== 'svg') {
    return 'raster_image_not_square';
  }

  return 'svg_dimensions_not_square';
};

/**
 * The prefix of the dimension codes of a kind.
 */
const dimensionsCode = (kind: ImageKind) => {
  if (kind !== 'svg') {
    return 'raster_image_dimensions';
  }

  return 'svg_dimensions';
};

/**
 * Requires an image's sides to be within the host's limits: square, at least 48 pixels and, for a raster image, at most
 * 4096. The codes name the kind of image.
 */
export const requireSides = (kind: ImageKind, info: ImageInfo): Result.Result<ImageInfo, ImageProblem> => {
  const found = `${info.width}x${info.height}`;

  if (info.width !== info.height) {
    return Result.fail(imageProblem(notSquareCode(kind), `must be square, not ${found}`));
  }

  if (info.width < MIN_SIDE) {
    return Result.fail(imageProblem(`${dimensionsCode(kind)}_too_small`, `must be at least ${MIN_SIDE}x${MIN_SIDE}, not ${found}`));
  }

  if (kind === 'raster_image' && info.width > MAX_RASTER_SIDE) {
    return Result.fail(imageProblem(`${dimensionsCode(kind)}_too_large`, `must be at most ${MAX_RASTER_SIDE}x${MAX_RASTER_SIDE}, not ${found}`));
  }

  return Result.succeed(info);
};
