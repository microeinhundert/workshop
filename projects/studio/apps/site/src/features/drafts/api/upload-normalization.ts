import { Effect, Schema } from 'effect';

import { ATTACHMENT_LIMIT } from '#src/features/drafts/api/attachment-download-limit.ts';
import { MAX_UPLOAD_PIXELS, providerSize, requireUploadDimensions, uploadSizeOutOfLimits } from '#src/features/drafts/model/image-size-limits.ts';
import type { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { openImage } from '#src/shared/api/opened-image.ts';
import { encodeUprightJpeg } from '#src/shared/api/upright-jpeg.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { AttachmentError, AttachmentFormatUnsupported, AttachmentImageInvalid, AttachmentValidationBusy } from '#src/shared/model/attachment-failures.ts';

/**
 * Longest image side, in pixels, the decoder reads.
 */
const MAX_SIDE = 65_535;

/**
 * Bytes per pixel of an RGBA bitmap, by which the decoder bounds the decoded size of an image before reading it.
 */
const RGBA_BYTES_PER_PIXEL = 4;

/**
 * Decoder limits that keep a hostile image from exhausting worker memory or time. Files of up to 1,000 frames, pages
 * or embedded images (an animated GIF, a multi-page TIFF, a phone JPEG with a depth or gain map) open, and only the
 * first is decoded. The decoded-size bound lets a full RGBA bitmap of the largest upload pass the decoder's check of
 * the header; the codec streams the decode, orientation, resize and encode in rows, so far less is held at once.
 */
const DECODE_LIMITS = {
  maxDecodedBytes: MAX_UPLOAD_PIXELS * RGBA_BYTES_PER_PIXEL,
  maxFrames: 1000,
  maxHeight: MAX_SIDE,
  maxInputBytes: ATTACHMENT_LIMIT.maxBytes,
  maxPixels: MAX_UPLOAD_PIXELS,
  maxWidth: MAX_SIDE,
};

/**
 * Opens the first frame of an image within the decoder limits; decoding is strict, so truncated or corrupt images are
 * rejected.
 */
const DECODE_OPTIONS = {
  frame: 0,
  limits: DECODE_LIMITS,
  tolerantDecoding: false,
};

/**
 * Opens an image's header within the decoder limits except for the pixel count, which the side limits bound instead,
 * so that Studio's size limits rather than the decoder judge an image over 64 megapixels.
 */
const HEADER_OPTIONS = {
  ...DECODE_OPTIONS,
  limits: {
    ...DECODE_LIMITS,
    maxPixels: MAX_SIDE * MAX_SIDE,
  },
};

/**
 * The codec rejection of an image whose header exceeds a decoder limit, such as one whose decoded bitmap would not
 * fit in the decoded-size bound.
 */
const isLimitExceeded = Schema.is(
  Schema.Struct({
    code: Schema.Literal('LIMIT_EXCEEDED'),
  }),
);

/**
 * The codec rejection of bytes in no image format a registered codec recognizes.
 */
const isUnsupportedFormat = Schema.is(
  Schema.Struct({
    code: Schema.Literal('UNSUPPORTED_FORMAT'),
  }),
);

/**
 * Failure for an image that does not decode completely or cannot be re-encoded as JPEG.
 */
const invalidImage = (cause: unknown) => {
  return AttachmentError.make({
    cause,
    message: 'Use a complete, valid still image.',
    reason: AttachmentImageInvalid.make(),
  });
};

/**
 * Failure for an image that cannot be opened: bytes in no format Studio reads fail as an unsupported format, any
 * other codec rejection as an invalid image.
 */
const unreadableImage = (cause: unknown) => {
  if (isUnsupportedFormat(cause)) {
    return AttachmentError.make({
      cause,
      message: "Studio can't read this image format. Attach a JPEG, PNG, HEIC, WebP, AVIF, GIF or TIFF image, or convert it to JPEG first.",
      reason: AttachmentFormatUnsupported.make(),
    });
  }

  return invalidImage(cause);
};

/**
 * Failure for an image whose header cannot be read: one too large for the decoder limits fails the size limits, any
 * other rejection as an unreadable image.
 */
const unreadableHeader = (cause: unknown) => {
  if (isLimitExceeded(cause)) {
    return uploadSizeOutOfLimits();
  }

  return unreadableImage(cause);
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
 * Reads an image's displayed size from its header and checks it against the size limits, whatever its format.
 */
const checkUsableSize = Effect.fnUntraced(function* (data: Uint8Array) {
  const { size } = yield* openImage(data, HEADER_OPTIONS, unreadableHeader);

  return yield* domain(() => {
    return requireUploadDimensions([size.width, size.height]);
  });
});

/**
 * Decodes every pixel of the image's first frame and re-encodes it as an upright JPEG of at most 16 megapixels, which
 * both proves the file complete and gives the provider one format within its input limit, without EXIF, XMP or IPTC
 * metadata.
 */
const decodeUpright = Effect.fnUntraced(function* (data: Uint8Array) {
  const opened = yield* openImage(data, DECODE_OPTIONS, unreadableImage);

  return yield* encodeUprightJpeg(opened, providerSize(opened.size), invalidImage);
});

/**
 * Checks the image's size from its header, then decodes its first frame into an upright JPEG.
 */
const checkedUpright = Effect.fnUntraced(function* (data: Uint8Array) {
  yield* checkUsableSize(data);

  return yield* decodeUpright(data);
});

/**
 * Normalizes an uploaded image of any format the codec library reads: under the given codec permit it checks the
 * image's size from its header and then stores an upright JPEG of its first frame with the source's ICC profile instead
 * of the original bytes. Only the wait for the permit is interruptible; the header check and the codec work run to
 * their end so the permit is never released while a codec is still reading the image or a bitmap is still in memory.
 */
export const normalizeImage = Effect.fn('Attachments.normalizeImage')(function* (data: Uint8Array, permit: CodecPermit['Service']) {
  const upright = yield* Effect.uninterruptible(checkedUpright(data)).pipe(permit.withPermit(codecBusy));

  return {
    data: upright.data,
    mime: 'image/jpeg',
  };
});
