import { Effect } from 'effect';
import type { ImageMetadata, ImageSource } from 'purejsimage/browser';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';

import type { PreviewRenderer } from '@/features/results/model/ports';
import type { PreviewSpec } from '@/features/results/model/preview-policy';
import { codecPermit } from '@/shared/api/image-codec-runtime';
import { PreviewUnavailableError } from '@/shared/model/errors';
import type { RangeImageSource } from '@/shared/model/ports';

const images = createImageLibrary({ codecs: [jpegCodec, pngCodec, webpCodec] });

const limits = {
  maxDecodedBytes: 96 * 1024 * 1024,
  maxFrames: 1,
  maxHeight: 8192,
  maxInputBytes: 48 * 1024 * 1024,
  maxPixels: 20000000,
  maxWidth: 8192,
};

// Shared per-isolate permit; interruption cannot overlap an unfinished codec pipeline.

// R2 ranges are buffered in bounded blocks, avoiding a request for every codec read.
function bufferedSource(source: RangeImageSource): ImageSource {
  const blockSize = 1024 * 1024;
  const cache = new Map<number, Uint8Array>();
  return {
    async read(offset: number, length: number) {
      // Promise callback required by the foreign codec API.
      return Effect.runPromise(
        Effect.gen(function* () {
          const amount = Math.min(length, source.size - offset);
          if (amount <= 0) return new Uint8Array();
          const start = Math.floor(offset / blockSize) * blockSize;
          if (amount > blockSize || offset + amount > start + blockSize) return yield* source.read(offset, amount);
          if (!cache.has(start)) {
            const block = yield* source.read(start, Math.min(blockSize, source.size - start));
            if (cache.size >= 2) cache.delete(cache.keys().next().value!);
            cache.set(start, block);
          }
          return cache.get(start)!.subarray(offset - start, offset - start + amount);
        }),
      );
    },
    size: source.size,
  };
}

function orientedDimensions(metadata: ImageMetadata) {
  const swapped = [5, 6, 7, 8].includes(metadata.orientation || 1);
  return {
    height: swapped ? metadata.width : metadata.height,
    width: swapped ? metadata.height : metadata.width,
  };
}

function failure(cause: unknown) {
  return new PreviewUnavailableError('Preview unavailable. The original image can still be downloaded.', { cause });
}

export class ImagePreviewRenderer implements PreviewRenderer {
  inspect(source: RangeImageSource) {
    return Effect.gen(function* () {
      const image = yield* Effect.tryPromise({
        catch: failure,
        try: async () => images.open(bufferedSource(source), { limits }),
      });
      const metadata = yield* Effect.tryPromise({
        catch: failure,
        try: async () => image.metadata(),
      });
      return orientedDimensions(metadata);
    });
  }
  render(source: RangeImageSource, spec: PreviewSpec) {
    return codecPermit.withPermit(
      Effect.uninterruptible(
        Effect.gen(function* () {
          const input = yield* Effect.tryPromise({
            catch: failure,
            try: async () => images.open(bufferedSource(source), { limits }),
          });
          const metadata = yield* Effect.tryPromise({
            catch: failure,
            try: async () => input.metadata(),
          });
          const size = orientedDimensions(metadata);
          let pipeline = input.autoOrient();
          let availableWidth = size.width;
          if (spec.view === 'gallery') {
            const width = Math.min(size.width, Math.floor((size.height * 4) / 5));
            const height = Math.min(size.height, Math.floor((width * 5) / 4));
            pipeline = pipeline.crop({
              height,
              width,
              x: Math.floor((size.width - width) / 2),
              y: Math.floor((size.height - height) / 2),
            });
            availableWidth = width;
          }
          const resized = pipeline.resize({
            kernel: 'lanczos3',
            width: Math.min(spec.width, availableWidth),
            withoutEnlargement: true,
          });
          const mime = metadata.hasAlpha ? 'image/png' : 'image/jpeg';
          const output = metadata.hasAlpha ? resized.png() : resized.jpeg({ background: '#ffffff', quality: spec.quality });
          const data = yield* Effect.tryPromise({
            catch: failure,
            try: async () => output.toBuffer(),
          });
          const fits = size.width <= spec.width && (spec.view !== 'gallery' || size.height <= (spec.width * 5) / 4);
          if (fits && source.size <= data.length && source.size <= 256 * 1024) {
            return {
              mime: metadata.mimeType,
              data: yield* source.read(0, source.size),
            };
          }
          return { data, mime };
        }).pipe(
          Effect.catchCause((cause) => {
            return Effect.fail(failure(cause));
          }),
        ),
      ),
    );
  }
}
