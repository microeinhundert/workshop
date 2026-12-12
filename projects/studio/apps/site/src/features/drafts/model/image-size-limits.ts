import { ByteSize, Result } from 'effect';

import { type ImageSize, requireHeaderDimensions } from '#src/features/drafts/model/image-header.ts';
import type { Dimensions } from '#src/shared/model/images.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Smallest width or height, in pixels, that still gives the model usable detail.
 */
const MIN_IMAGE_SIDE = 256;

/**
 * Pixels in a megapixel, the unit the size messages name.
 */
const PIXELS_PER_MEGAPIXEL = 1_000_000;

/**
 * Largest pixel count accepted, matching the provider's input limit.
 */
export const MAX_IMAGE_PIXELS = 16_000_000;

/**
 * Largest pixel count of an uploaded image, which Studio shrinks to `MAX_IMAGE_PIXELS` while normalizing it; a 64 MP
 * phone photo shrinks in about 2.5 s of CPU and 55 MiB of codec memory.
 */
export const MAX_UPLOAD_PIXELS = 64_000_000;

/**
 * Largest image Studio takes into memory for an attachment, in bytes (9 MiB).
 */
export const MAX_ATTACHMENT_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(9));

/**
 * The failure of an image too small for useful results or larger than the given pixel count.
 */
const sizeOutOfLimits = (maxPixels: number) => {
  return ValidationError.make({
    message: `Images must be at least ${MIN_IMAGE_SIDE}×${MIN_IMAGE_SIDE} and at most ${maxPixels / PIXELS_PER_MEGAPIXEL} megapixels`,
  });
};

/**
 * Fails when an image is too small for useful results or has more pixels than the given count.
 */
const requireDimensionsWithin = (maxPixels: number) => {
  return ([width, height]: ImageSize): Result.Result<ImageSize, ValidationError> => {
    if (width < MIN_IMAGE_SIDE || height < MIN_IMAGE_SIDE || width * height > maxPixels) {
      return Result.fail(sizeOutOfLimits(maxPixels));
    }

    return Result.succeed([width, height]);
  };
};

/**
 * The largest size of at most `MAX_IMAGE_PIXELS` in an image's aspect ratio, or the image's own size when it fits: the
 * width is rounded down first and the height follows from it, so their product never exceeds the limit.
 */
export const providerSize = (size: Dimensions): Dimensions => {
  if (size.width * size.height <= MAX_IMAGE_PIXELS) {
    return size;
  }

  const width = Math.floor(Math.sqrt((MAX_IMAGE_PIXELS * size.width) / size.height));

  return {
    height: Math.floor((width * size.height) / size.width),
    width,
  };
};

/**
 * The failure of an upload too small for useful results or too large to shrink.
 */
export const uploadSizeOutOfLimits = () => {
  return sizeOutOfLimits(MAX_UPLOAD_PIXELS);
};

/**
 * Fails when shrinking an upload to `MAX_IMAGE_PIXELS` would leave a side shorter than `MIN_IMAGE_SIDE`, as it does for
 * an image narrower than about 1:244.
 */
const requireShrinkableDimensions = ([width, height]: ImageSize): Result.Result<ImageSize, ValidationError> => {
  const shrunk = providerSize({
    height,
    width,
  });

  if (shrunk.width < MIN_IMAGE_SIDE || shrunk.height < MIN_IMAGE_SIDE) {
    return Result.fail(uploadSizeOutOfLimits());
  }

  return Result.succeed([width, height]);
};

/**
 * Fails when an upload is too small for useful results, too large to shrink, or so narrow that shrinking it leaves a
 * side too short.
 */
export const requireUploadDimensions = (size: ImageSize): Result.Result<ImageSize, ValidationError> => {
  return Result.flatMap(requireDimensionsWithin(MAX_UPLOAD_PIXELS)(size), requireShrinkableDimensions);
};

/**
 * Reads an image's width and height from its header and checks that they fit the provider's size limits, failing when
 * the bytes are not a valid image of the declared format or the image is too small or too large.
 */
export const requireImageSize = (data: Uint8Array, mime: string): Result.Result<ImageSize, ValidationError> => {
  return Result.flatMap(requireHeaderDimensions(data, mime), requireDimensionsWithin(MAX_IMAGE_PIXELS));
};
