import { Effect, Option, Result, Stream } from 'effect';
import { MemorySource } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';

import { ATTACHMENT_LIMIT } from '#src/features/drafts/api/attachment-download-limit.ts';
import { MAX_IMAGE_PIXELS, requireImageSize } from '#src/features/drafts/model/image-size-limits.ts';
import { withCodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { AttachmentError, AttachmentImageInvalid, AttachmentValidationBusy } from '#src/shared/model/attachment-errors.ts';

/**
 * The image codec interface shared by the PNG and JPEG decoders.
 */
type ImageCodec = typeof pngCodec;

/**
 * Creates a streaming decoder of one image codec.
 */
type DecoderFactory = NonNullable<ImageCodec['createDecoder']>;

/**
 * Decoder limits that keep a hostile image from exhausting worker memory or time.
 */
const DECODE_LIMITS = {
  maxDecodedBytes: 64 * 1024 * 1024,
  maxFrames: 1,
  maxHeight: 65_535,
  maxInputBytes: ATTACHMENT_LIMIT.maxBytes,
  maxPixels: MAX_IMAGE_PIXELS,
  maxWidth: 65_535,
};

/**
 * Strict decoding, so truncated or corrupt images are rejected.
 */
const DECODE_OPTIONS = {
  tolerantDecoding: false,
};

/**
 * Failure for an image that does not decode completely as a single still frame.
 */
const invalidImage = () => {
  return AttachmentError.make({
    message: 'Use a complete, valid JPEG or PNG still photo.',
    reason: AttachmentImageInvalid.make(),
  });
};

/**
 * Codec for the detected MIME type; anything that is not PNG was detected as JPEG.
 */
const codecFor = (mime: string): ImageCodec => {
  if (mime === 'image/png') {
    return pngCodec;
  }

  return jpegCodec;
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
 * Returns the codec's decoder factory, failing when the codec cannot decode.
 */
const requireDecoderFactory = (codec: ImageCodec) => {
  return Effect.fromOption(Option.fromUndefinedOr(codec.createDecoder?.bind(codec))).pipe(Effect.mapError(invalidImage));
};

/**
 * Decodes the whole image without keeping the pixels, proving the file is complete and
 * valid before it is stored.
 */
const decodeEveryPixel = Effect.fnUntraced(function* (codec: ImageCodec, createDecoder: DecoderFactory, source: MemorySource) {
  const metadata = yield* Effect.tryPromise({
    catch: invalidImage,
    try: (signal) => {
      return codec.metadata(source, DECODE_LIMITS, {
        ...DECODE_OPTIONS,
        signal,
      });
    },
  });

  yield* Effect.fromResult(requireSingleFrame(metadata.frames));

  const decoder = yield* Effect.tryPromise({
    catch: invalidImage,
    try: (signal) => {
      return createDecoder(source, DECODE_LIMITS, {
        ...DECODE_OPTIONS,
        signal,
      });
    },
  });

  yield* Stream.fromAsyncIterable(decoder.decode(), invalidImage).pipe(Stream.runDrain);
});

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
 * Decode every pixel block without retaining/re-encoding the original upload.
 */
export const validateUpload = Effect.fn('Attachments.validateUpload')(function* (data: Uint8Array, mime: string) {
  yield* Effect.fromResult(requireImageSize(data, mime));
  const codec = codecFor(mime);
  const source = new MemorySource(data);
  const createDecoder = yield* requireDecoderFactory(codec);
  yield* decodeEveryPixel(codec, createDecoder, source).pipe(withCodecPermit(codecBusy));
});
