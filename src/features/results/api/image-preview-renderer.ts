import { Effect, HashSet } from 'effect';
import { createImageLibrary, type Image, type ImageMetadata, type ImageSource } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';

import type { PreviewRenderer } from '@/features/results/model/ports';
import type { PreviewSpec } from '@/features/results/model/preview-policy';
import { codecPermit } from '@/shared/api/image-codec-runtime';
import { PreviewUnavailableError } from '@/shared/model/errors';
import type { RangeImageSource } from '@/shared/model/ports';
import type { Dimensions } from '@/shared/model/types';

const IMAGES = createImageLibrary({ codecs: [jpegCodec, pngCodec, webpCodec] });

const LIMITS = {
  maxDecodedBytes: 96 * 1024 * 1024,
  maxFrames: 1,
  maxHeight: 8192,
  maxInputBytes: 48 * 1024 * 1024,
  maxPixels: 20_000_000,
  maxWidth: 8192,
};

const MAX_CACHED_BLOCKS = 2;

const MAX_PASSTHROUGH_BYTES = 256 * 1024;

const READ_BLOCK_BYTES = 1024 * 1024;

const SWAPPED_ORIENTATIONS = HashSet.make(5, 6, 7, 8);

const previewUnavailable = (cause: unknown) => {
  return new PreviewUnavailableError('Preview unavailable. The original image can still be downloaded.', { cause });
};

const evictOldest = (cache: Map<number, Uint8Array>) => {
  const oldest = cache.keys().next();
  if (oldest.done === true) {
    return;
  }
  cache.delete(oldest.value);
};

/** Buffers R2 range reads in bounded blocks, avoiding a request for every codec read. */
const bufferedSource = (source: RangeImageSource): ImageSource => {
  const cache = new Map<number, Uint8Array>();

  const cachedBlock = Effect.fnUntraced(function* (start: number) {
    const cached = cache.get(start);
    if (cached !== undefined) {
      return cached;
    }
    const block = yield* source.read(start, Math.min(READ_BLOCK_BYTES, source.size - start));
    if (cache.size >= MAX_CACHED_BLOCKS) {
      evictOldest(cache);
    }
    cache.set(start, block);
    return block;
  });

  const readRange = Effect.fnUntraced(function* (offset: number, length: number) {
    const amount = Math.min(length, source.size - offset);
    if (amount <= 0) {
      return new Uint8Array();
    }
    const start = Math.floor(offset / READ_BLOCK_BYTES) * READ_BLOCK_BYTES;
    if (amount > READ_BLOCK_BYTES || offset + amount > start + READ_BLOCK_BYTES) {
      return yield* source.read(offset, amount);
    }
    const block = yield* cachedBlock(start);
    return block.subarray(offset - start, offset - start + amount);
  });

  return {
    // The foreign codec API requires a Promise-returning reader.
    read: async (offset: number, length: number) => {
      return await Effect.runPromise(readRange(offset, length));
    },
    size: source.size,
  };
};

const orientedDimensions = (metadata: ImageMetadata): Dimensions => {
  if (!HashSet.has(SWAPPED_ORIENTATIONS, metadata.orientation ?? 1)) {
    return { height: metadata.height, width: metadata.width };
  }
  return { height: metadata.width, width: metadata.height };
};

const openImage = Effect.fnUntraced(function* (source: RangeImageSource) {
  const image = yield* Effect.tryPromise({
    catch: previewUnavailable,
    try: async () => {
      return await IMAGES.open(bufferedSource(source), { limits: LIMITS });
    },
  });
  const metadata = yield* Effect.tryPromise({
    catch: previewUnavailable,
    try: async () => {
      return await image.metadata();
    },
  });
  return { image, metadata, size: orientedDimensions(metadata) };
});

/** The centered 4:5 region gallery previews are cropped to. */
const galleryCrop = (size: Dimensions) => {
  const width = Math.min(size.width, Math.floor((size.height * 4) / 5));
  const height = Math.min(size.height, Math.floor((width * 5) / 4));
  return {
    height,
    width,
    // oxlint-disable-next-line eslint/id-length -- purejsimage's CropOptions names the offsets x and y
    x: Math.floor((size.width - width) / 2),
    // oxlint-disable-next-line eslint/id-length -- purejsimage's CropOptions names the offsets x and y
    y: Math.floor((size.height - height) / 2),
  };
};

const framePreview = (image: Image, size: Dimensions, spec: PreviewSpec) => {
  if (spec.view !== 'gallery') {
    return { availableWidth: size.width, framed: image };
  }
  const region = galleryCrop(size);
  return { availableWidth: region.width, framed: image.crop(region) };
};

const encodePreview = (image: Image, metadata: ImageMetadata, spec: PreviewSpec) => {
  if (metadata.hasAlpha) {
    return { encoded: image.png(), mime: 'image/png' };
  }
  return { encoded: image.jpeg({ background: '#ffffff', quality: spec.quality }), mime: 'image/jpeg' };
};

const fitsWithoutResize = (size: Dimensions, spec: PreviewSpec) => {
  if (size.width > spec.width) {
    return false;
  }
  return spec.view !== 'gallery' || size.height <= (spec.width * 5) / 4;
};

const renderPreview = Effect.fnUntraced(function* (source: RangeImageSource, spec: PreviewSpec) {
  const { image, metadata, size } = yield* openImage(source);
  const { availableWidth, framed } = framePreview(image.autoOrient(), size, spec);
  const resized = framed.resize({ kernel: 'lanczos3', width: Math.min(spec.width, availableWidth), withoutEnlargement: true });
  const { encoded, mime } = encodePreview(resized, metadata, spec);
  const data = yield* Effect.tryPromise({
    catch: previewUnavailable,
    try: async () => {
      return await encoded.toBuffer();
    },
  });
  const isOriginalSmaller = source.size <= data.length && source.size <= MAX_PASSTHROUGH_BYTES;
  if (fitsWithoutResize(size, spec) && isOriginalSmaller) {
    return { data: yield* source.read(0, source.size), mime: metadata.mimeType };
  }
  return { data, mime };
});

export class ImagePreviewRenderer implements PreviewRenderer {
  inspect(source: RangeImageSource) {
    return Effect.gen(function* () {
      const { size } = yield* openImage(source);
      return size;
    });
  }

  render(source: RangeImageSource, spec: PreviewSpec) {
    const rendered = renderPreview(source, spec).pipe(
      Effect.catchCause((cause) => {
        return Effect.fail(previewUnavailable(cause));
      }),
    );
    return codecPermit.withPermit(Effect.uninterruptible(rendered));
  }
}
