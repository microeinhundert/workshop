import { Effect, Stream } from 'effect';
import { MemorySource } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';

import { imageDimensions, requireImageDimensions } from '@/features/drafts/model/image-guards';
import { codecPermit } from '@/shared/api/image-codec-runtime';
import { AttachmentError } from '@/shared/model/errors';

type ImageCodec = typeof pngCodec;

type DecoderFactory = NonNullable<ImageCodec['createDecoder']>;

/**
 * Decoder limits that keep a hostile image from exhausting worker memory or time.
 */
const DECODE_LIMITS = {
  maxDecodedBytes: 64 * 1024 * 1024,
  maxFrames: 1,
  maxHeight: 65_535,
  maxInputBytes: 9 * 1024 * 1024,
  maxPixels: 16_000_000,
  maxWidth: 65_535,
};

/**
 * Strict decoding, so truncated or corrupt images are rejected.
 */
const DECODE_OPTIONS = { tolerantDecoding: false };

/**
 * Failure for an image that does not decode completely as a single still frame.
 */
const invalidImage = () => {
  return new AttachmentError('ATTACHMENT_IMAGE_INVALID', 'Use a complete, valid JPEG or PNG still photo.', { stage: 'image_validation' });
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
 * Fails for animated images, which the provider cannot use.
 */
const requireSingleFrame = (frames: number | undefined): Effect.Effect<void, AttachmentError> => {
  if ((frames ?? 1) !== 1) {
    return Effect.fail(invalidImage());
  }

  return Effect.void;
};

/**
 * Returns the codec's decoder factory, failing when the codec cannot decode.
 */
const requireDecoderFactory = (codec: ImageCodec): Effect.Effect<DecoderFactory, AttachmentError> => {
  const createDecoder = codec.createDecoder?.bind(codec);

  if (createDecoder === undefined) {
    return Effect.fail(invalidImage());
  }

  return Effect.succeed(createDecoder);
};

/**
 * Decodes the whole image without keeping the pixels, proving the file is complete and
 * valid before it is stored.
 */
const decodeEveryPixel = (codec: ImageCodec, createDecoder: DecoderFactory, source: MemorySource) => {
  return Effect.gen(function* () {
    const metadata = yield* Effect.tryPromise({
      catch: invalidImage,
      try: async (signal) => {
        const imageMetadata = await codec.metadata(source, DECODE_LIMITS, { ...DECODE_OPTIONS, signal });

        return imageMetadata;
      },
    });

    yield* requireSingleFrame(metadata.frames);

    const decoder = yield* Effect.tryPromise({
      catch: invalidImage,
      try: async (signal) => {
        const imageDecoder = await createDecoder(source, DECODE_LIMITS, { ...DECODE_OPTIONS, signal });

        return imageDecoder;
      },
    });

    yield* Stream.fromAsyncIterable(decoder.decode(), invalidImage).pipe(Stream.runDrain);
  });
};

/**
 * Decode every pixel block without retaining/re-encoding the original upload.
 */
export const validateUpload = Effect.fn('Attachments.validate')(function* (data: Uint8Array, mime: string) {
  const [width, height] = yield* Effect.fromResult(imageDimensions(data, mime));
  yield* Effect.fromResult(requireImageDimensions(width, height));
  const codec = codecFor(mime);
  const source = new MemorySource(data);
  const createDecoder = yield* requireDecoderFactory(codec);
  yield* codecPermit.withPermit(decodeEveryPixel(codec, createDecoder, source));
});
