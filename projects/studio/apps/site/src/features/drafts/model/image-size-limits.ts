import { ByteSize, Result } from 'effect';

import { type ImageSize, requireHeaderDimensions } from '#src/features/drafts/model/image-header.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Smallest width or height, in pixels, that still gives the model usable detail.
 */
const MIN_IMAGE_SIDE = 256;

/**
 * Largest pixel count accepted, matching the provider's input limit.
 */
export const MAX_IMAGE_PIXELS = 16_000_000;

/**
 * Largest image Studio takes into memory for an attachment, in bytes (9 MiB).
 */
export const MAX_ATTACHMENT_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(9));

/**
 * The failure of an image too small for useful results or too large for the provider.
 */
export const imageSizeOutOfLimits = () => {
  return ValidationError.make({
    message: 'Images must be at least 256×256 and at most 16 megapixels',
  });
};

/**
 * Fails when an image is too small for useful results or too large for the provider.
 */
export const requireImageDimensions = ([width, height]: ImageSize): Result.Result<ImageSize, ValidationError> => {
  if (width < MIN_IMAGE_SIDE || height < MIN_IMAGE_SIDE || width * height > MAX_IMAGE_PIXELS) {
    return Result.fail(imageSizeOutOfLimits());
  }

  return Result.succeed([width, height]);
};

/**
 * Reads an image's width and height from its header and checks that they fit the size limits, failing when the
 * bytes are not a valid image of the declared format or the image is too small or too large.
 */
export const requireImageSize = (data: Uint8Array, mime: string): Result.Result<ImageSize, ValidationError> => {
  return Result.flatMap(requireHeaderDimensions(data, mime), requireImageDimensions);
};
