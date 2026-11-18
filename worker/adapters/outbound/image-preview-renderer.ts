import { Effect, Semaphore } from 'effect';
import type { ImageMetadata, ImageSource } from 'purejsimage/browser';
import type { RangeImageSource, PreviewRenderer } from '../../application/ports.ts';
import type { PreviewSpec } from '../../application/preview-policy.ts';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';
import { PreviewUnavailableError } from '../../application/errors.ts';

const images = createImageLibrary({ codecs: [jpegCodec, pngCodec, webpCodec] });
const limits = {
  maxWidth: 8192,
  maxHeight: 8192,
  maxPixels: 20000000,
  maxInputBytes: 48 * 1024 * 1024,
  maxDecodedBytes: 96 * 1024 * 1024,
  maxFrames: 1,
};
// Shared per-isolate permit; interruption cannot overlap an unfinished codec pipeline.
const codecPermit = Semaphore.makeUnsafe(1);

// R2 ranges are buffered in bounded blocks, avoiding a request for every codec read.
function bufferedSource(source: RangeImageSource): ImageSource {
  const blockSize = 1024 * 1024;
  const cache = new Map<number, Uint8Array>();
  return {
    size: source.size,
    read(offset: number, length: number) {
      // Promise callback required by the foreign codec API.
      return Effect.runPromise(
        Effect.gen(function* () {
          const amount = Math.min(length, source.size - offset);
          if (amount <= 0) return new Uint8Array();
          const start = Math.floor(offset / blockSize) * blockSize;
          if (amount > blockSize || offset + amount > start + blockSize)
            return yield* source.read(offset, amount);
          if (!cache.has(start)) {
            const block = yield* source.read(
              start,
              Math.min(blockSize, source.size - start),
            );
            if (cache.size >= 2) cache.delete(cache.keys().next().value!);
            cache.set(start, block);
          }
          return cache.get(start)!.subarray(offset - start, offset - start + amount);
        }),
      );
    },
  };
}
function orientedDimensions(metadata: ImageMetadata) {
  const swapped = [5, 6, 7, 8].includes(metadata.orientation || 1);
  return {
    width: swapped ? metadata.height : metadata.width,
    height: swapped ? metadata.width : metadata.height,
  };
}
function failure(cause: unknown) {
  return new PreviewUnavailableError(
    'Preview unavailable. The original image can still be downloaded.',
    { cause },
  );
}

export class ImagePreviewRenderer implements PreviewRenderer {
  inspect(source: RangeImageSource) {
    return Effect.gen(function* () {
      const image = yield* Effect.tryPromise({
        try: () => images.open(bufferedSource(source), { limits }),
        catch: failure,
      });
      const metadata = yield* Effect.tryPromise({
        try: () => image.metadata(),
        catch: failure,
      });
      return orientedDimensions(metadata);
    });
  }
  render(source: RangeImageSource, spec: PreviewSpec) {
    return codecPermit.withPermit(
      Effect.uninterruptible(
        Effect.gen(function* () {
          const input = yield* Effect.tryPromise({
            try: () => images.open(bufferedSource(source), { limits }),
            catch: failure,
          });
          const metadata = yield* Effect.tryPromise({
            try: () => input.metadata(),
            catch: failure,
          });
          const size = orientedDimensions(metadata);
          let pipeline = input.autoOrient();
          let availableWidth = size.width;
          if (spec.view === 'gallery') {
            const width = Math.min(size.width, Math.floor((size.height * 4) / 5));
            const height = Math.min(size.height, Math.floor((width * 5) / 4));
            pipeline = pipeline.crop({
              x: Math.floor((size.width - width) / 2),
              y: Math.floor((size.height - height) / 2),
              width,
              height,
            });
            availableWidth = width;
          }
          const resized = pipeline.resize({
            width: Math.min(spec.width, availableWidth),
            withoutEnlargement: true,
            kernel: 'lanczos3',
          });
          const mime = metadata.hasAlpha ? 'image/png' : 'image/jpeg';
          const output = metadata.hasAlpha
            ? resized.png()
            : resized.jpeg({ quality: spec.quality, background: '#ffffff' });
          const data = yield* Effect.tryPromise({
            try: () => output.toBuffer(),
            catch: failure,
          });
          const fits =
            size.width <= spec.width &&
            (spec.view !== 'gallery' || size.height <= (spec.width * 5) / 4);
          if (fits && source.size <= data.length && source.size <= 256 * 1024)
            return {
              mime: metadata.mimeType,
              data: yield* source.read(0, source.size),
            };
          return { mime, data };
        }).pipe(Effect.catchCause((cause) => Effect.fail(failure(cause)))),
      ),
    );
  }
}
