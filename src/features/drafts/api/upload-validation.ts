import { Effect, Stream } from 'effect';
import { MemorySource } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';

import { imageDimensions, requireImageDimensions } from '@/features/drafts/model/image-guards';
import { codecPermit } from '@/shared/api/image-codec-runtime';
import { AttachmentError } from '@/shared/model/errors';

type ImageCodec = typeof pngCodec;

type DecoderFactory = NonNullable<ImageCodec['createDecoder']>;

const DECODE_LIMITS = {
  maxDecodedBytes: 64 * 1024 * 1024,
  maxFrames: 1,
  maxHeight: 65_535,
  maxInputBytes: 9 * 1024 * 1024,
  maxPixels: 16_000_000,
  maxWidth: 65_535,
};

const DECODE_OPTIONS = { tolerantDecoding: false };

const invalidImage = () => {
  return new AttachmentError('ATTACHMENT_IMAGE_INVALID', 'Use a complete, valid JPEG or PNG still photo.', { stage: 'image_validation' });
};

const codecFor = (mime: string): ImageCodec => {
  if (mime === 'image/png') {
    return pngCodec;
  }
  return jpegCodec;
};

const requireSingleFrame = (frames: number | undefined): Effect.Effect<void, AttachmentError> => {
  if ((frames ?? 1) !== 1) {
    return Effect.fail(invalidImage());
  }
  return Effect.void;
};

const requireDecoderFactory = (codec: ImageCodec): Effect.Effect<DecoderFactory, AttachmentError> => {
  const createDecoder = codec.createDecoder?.bind(codec);
  if (createDecoder === undefined) {
    return Effect.fail(invalidImage());
  }
  return Effect.succeed(createDecoder);
};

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

/** Decode every pixel block without retaining/re-encoding the original upload. */
export const validateUpload = Effect.fn('Attachments.validate')(function* (data: Uint8Array, mime: string) {
  const [width, height] = yield* Effect.fromResult(imageDimensions(data, mime));
  yield* Effect.fromResult(requireImageDimensions(width, height));
  const codec = codecFor(mime);
  const source = new MemorySource(data);
  const createDecoder = yield* requireDecoderFactory(codec);
  yield* codecPermit.withPermit(decodeEveryPixel(codec, createDecoder, source));
});
