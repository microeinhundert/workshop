import { Effect, Stream } from 'effect';
import { MemorySource } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { imageDimensions, requireImageDimensions } from '../../domain/image-guards.ts';
import { AttachmentError } from '../../application/errors.ts';
import { codecPermit } from './image-codec-runtime.ts';
const limits = {
  maxWidth: 65535,
  maxHeight: 65535,
  maxPixels: 16000000,
  maxInputBytes: 9 * 1024 * 1024,
  maxFrames: 1,
  maxDecodedBytes: 64 * 1024 * 1024,
};
const invalid = (_cause?: unknown) =>
  new AttachmentError(
    'ATTACHMENT_IMAGE_INVALID',
    'Use a complete, valid JPEG or PNG still photo.',
    { stage: 'image_validation' },
  );
/** Decode every pixel block without retaining/re-encoding the original upload. */
export const validateUpload = Effect.fn('Attachments.validate')(function* (
  data: Uint8Array,
  mime: string,
) {
  const [width, height] = yield* Effect.fromResult(imageDimensions(data, mime));
  yield* Effect.fromResult(requireImageDimensions(width, height));
  const codec = mime === 'image/png' ? pngCodec : jpegCodec;
  const source = new MemorySource(data);
  const createDecoder = codec.createDecoder;
  if (!createDecoder) return yield* Effect.fail(invalid());
  yield* codecPermit.withPermit(
    Effect.gen(function* () {
      const metadata = yield* Effect.tryPromise({
        try: (signal) =>
          codec.metadata(source, limits, { signal, tolerantDecoding: false }),
        catch: invalid,
      });
      if ((metadata.frames ?? 1) !== 1) return yield* Effect.fail(invalid());
      const decoder = yield* Effect.tryPromise({
        try: (signal) =>
          createDecoder(source, limits, { signal, tolerantDecoding: false }),
        catch: invalid,
      });
      yield* Stream.fromAsyncIterable(decoder.decode(), invalid).pipe(Stream.runDrain);
    }),
  );
});
