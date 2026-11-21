import { Effect, Option, Result } from 'effect';

import { ATTACHMENT_LIMIT } from '#src/features/drafts/api/attachment-download-limit.ts';
import { MAX_IMAGE_PIXELS, requireImageSize } from '#src/features/drafts/model/image-size-limits.ts';
import { withCodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { openImage } from '#src/shared/api/opened-image.ts';
import { encodeUprightJpeg } from '#src/shared/api/upright-jpeg.ts';
import { AttachmentError, AttachmentImageInvalid, AttachmentValidationBusy } from '#src/shared/model/attachment-errors.ts';

/**
 * Decoder limits that keep a hostile image from exhausting worker memory or time; decoding is strict, so truncated
 * or corrupt images are rejected.
 */
const DECODE_OPTIONS = {
  limits: {
    maxDecodedBytes: 64 * 1024 * 1024,
    maxFrames: 1,
    maxHeight: 65_535,
    maxInputBytes: ATTACHMENT_LIMIT.maxBytes,
    maxPixels: MAX_IMAGE_PIXELS,
    maxWidth: 65_535,
  },
  tolerantDecoding: false,
};

/**
 * Failure for an image that does not decode completely as a single still frame or cannot be re-encoded as JPEG.
 */
const invalidImage = (cause?: unknown) => {
  return AttachmentError.make({
    cause,
    message: 'Use a complete, valid JPEG or PNG still photo in RGB or grayscale.',
    reason: AttachmentImageInvalid.make(),
  });
};

/**
 * Fails for animated images, which the provider cannot use; a codec that reports no frame
 * count decodes a still image.
 */
const requireSingleFrame = (frames: number | undefined): Result.Result<void, AttachmentError> => {
  const isAnimated = Option.exists(Option.fromUndefinedOr(frames), (count) => {
    return count !== 1;
  });

  if (isAnimated) {
    return Result.fail(invalidImage());
  }

  return Result.void;
};

/**
 * The failure of an upload that waited too long for the codec work of other requests.
 */
const codecBusy = () => {
  return AttachmentError.make({
    message: 'Studio is busy checking other images. Try again in a moment.',
    reason: AttachmentValidationBusy.make(),
  });
};

/**
 * Decodes every pixel of a still image and re-encodes it as an upright JPEG, which both proves the file complete and
 * gives the provider one format without EXIF, XMP or IPTC metadata.
 */
const decodeUpright = Effect.fnUntraced(function* (data: Uint8Array) {
  const opened = yield* openImage(data, DECODE_OPTIONS, invalidImage);
  yield* Effect.fromResult(requireSingleFrame(opened.metadata.frames));

  return yield* encodeUprightJpeg(opened, invalidImage);
});

/**
 * Normalizes an uploaded JPEG or PNG under the codec permit: checks its size, then stores an upright JPEG with the
 * source's ICC profile instead of the original bytes, whatever format it arrived in. Only the wait for the permit is
 * interruptible; the codec work runs to its end so the permit is never released while a bitmap is still in memory.
 */
export const normalizeImage = Effect.fn('Attachments.normalizeImage')(function* (data: Uint8Array, mime: string) {
  yield* Effect.fromResult(requireImageSize(data, mime));
  const upright = yield* Effect.uninterruptible(decodeUpright(data)).pipe(withCodecPermit(codecBusy));

  return {
    data: upright.data,
    mime: 'image/jpeg',
  };
});
