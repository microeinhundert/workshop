import { Array, Effect, HashSet, MutableRef, Number, Option } from 'effect';
import { createImageLibrary, type Image, type ImageMetadata, type ImageSource } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';

import type { PreviewRenderer } from '@/features/results/model/ports';
import type { PreviewSpec } from '@/features/results/model/preview-policy';
import { codecPermit } from '@/shared/api/image-codec-runtime';
import { PreviewUnavailableError } from '@/shared/model/errors';
import type { RangeImageSource } from '@/shared/model/ports';
import type { Dimensions } from '@/shared/model/schemas';

/**
 * The codec library, limited to the formats the generator and uploads produce.
 */
const IMAGES = createImageLibrary({ codecs: [jpegCodec, pngCodec, webpCodec] });

/**
 * Decoding limits that keep a hostile or oversized original from exhausting Worker memory.
 */
const LIMITS = {
  maxDecodedBytes: 96 * 1024 * 1024,
  maxFrames: 1,
  maxHeight: 8192,
  maxInputBytes: 48 * 1024 * 1024,
  maxPixels: 20_000_000,
  maxWidth: 8192,
};

/**
 * Read blocks kept per source; codecs mostly read forward, so two blocks absorb small look-backs.
 */
const MAX_CACHED_BLOCKS = 2;

/**
 * Originals up to this size are served unchanged when they fit and are no larger than the rendered preview.
 */
const MAX_PASSTHROUGH_BYTES = 256 * 1024;

/**
 * Size of one buffered range read from storage.
 */
const READ_BLOCK_BYTES = 1024 * 1024;

/**
 * EXIF orientations that rotate the image by 90 degrees and so swap width and height.
 */
const SWAPPED_ORIENTATIONS = HashSet.make(5, 6, 7, 8);

/**
 * The typed failure for any decode or encode problem; the original stays downloadable.
 */
const previewUnavailable = (cause: unknown) => {
  return PreviewUnavailableError.make({ cause, message: 'Preview unavailable. The original image can still be downloaded.' });
};

/**
 * One buffered range read: the offset it starts at and its bytes.
 */
interface CachedBlock {
  readonly bytes: Uint8Array;
  readonly start: number;
}

/**
 * The cached block starting at `start`, if it is still buffered.
 */
const findBlock = (cache: readonly CachedBlock[], start: number) => {
  return Option.map(
    Array.findFirst(cache, (block) => {
      return block.start === start;
    }),
    (block) => {
      return block.bytes;
    },
  );
};

/**
 * The block starting at `start`, read from storage only when it is not cached. Blocks are kept in insertion
 * order and the oldest is evicted first.
 */
const cachedBlock = Effect.fnUntraced(function* (source: RangeImageSource, cache: MutableRef.MutableRef<readonly CachedBlock[]>, start: number) {
  const cached = findBlock(MutableRef.get(cache), start);

  if (Option.isSome(cached)) {
    return cached.value;
  }

  const bytes = yield* source.read(start, Number.min(READ_BLOCK_BYTES, source.size - start));
  MutableRef.update(cache, (blocks) => {
    return Array.takeRight(Array.append(blocks, { bytes, start }), MAX_CACHED_BLOCKS);
  });

  return bytes;
});

/**
 * Buffers R2 range reads in bounded blocks, avoiding a request for every codec read.
 */
const bufferedSource = (source: RangeImageSource): ImageSource => {
  const cache = MutableRef.make<readonly CachedBlock[]>([]);

  /**
   * Serves a codec read from one cached block, or straight from storage when it spans blocks.
   */
  const readRange = Effect.fnUntraced(function* (offset: number, length: number) {
    const amount = Number.min(length, source.size - offset);

    if (amount <= 0) {
      return new Uint8Array();
    }

    const start = Math.floor(offset / READ_BLOCK_BYTES) * READ_BLOCK_BYTES;

    if (amount > READ_BLOCK_BYTES || offset + amount > start + READ_BLOCK_BYTES) {
      return yield* source.read(offset, amount);
    }

    const block = yield* cachedBlock(source, cache, start);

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

/**
 * The displayed dimensions of an image, after applying its EXIF orientation.
 */
const orientedDimensions = (metadata: ImageMetadata): Dimensions => {
  if (!HashSet.has(SWAPPED_ORIENTATIONS, metadata.orientation ?? 1)) {
    return { height: metadata.height, width: metadata.width };
  }

  return { height: metadata.width, width: metadata.height };
};

/**
 * Opens an original and reads its metadata and displayed size.
 */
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

/**
 * The centered 4:5 region gallery previews are cropped to.
 */
const galleryCrop = (size: Dimensions) => {
  const width = Number.min(size.width, Math.floor((size.height * 4) / 5));
  const height = Number.min(size.height, Math.floor((width * 5) / 4));

  return {
    height,
    width,
    // oxlint-disable-next-line eslint/id-length -- purejsimage's CropOptions names the offsets x and y
    x: Math.floor((size.width - width) / 2),
    // oxlint-disable-next-line eslint/id-length -- purejsimage's CropOptions names the offsets x and y
    y: Math.floor((size.height - height) / 2),
  };
};

/**
 * Crops gallery previews to their 4:5 frame and reports the width left to scale from.
 */
const framePreview = (image: Image, size: Dimensions, spec: PreviewSpec) => {
  if (spec.view !== 'gallery') {
    return { availableWidth: size.width, framed: image };
  }

  const region = galleryCrop(size);

  return { availableWidth: region.width, framed: image.crop(region) };
};

/**
 * Encodes images with transparency as PNG and everything else as JPEG on white.
 */
const encodePreview = (image: Image, metadata: ImageMetadata, spec: PreviewSpec) => {
  if (metadata.hasAlpha) {
    return { encoded: image.png(), mime: 'image/png' };
  }

  return { encoded: image.jpeg({ background: '#ffffff', quality: spec.quality }), mime: 'image/jpeg' };
};

/**
 * Whether the original already fits the requested preview without scaling or cropping.
 */
const fitsWithoutResize = (size: Dimensions, spec: PreviewSpec) => {
  if (size.width > spec.width) {
    return false;
  }

  return spec.view !== 'gallery' || size.height <= (spec.width * 5) / 4;
};

/**
 * Renders a preview, serving a small original unchanged when that is no larger than the preview.
 */
const renderPreview = Effect.fnUntraced(function* (source: RangeImageSource, spec: PreviewSpec) {
  const { image, metadata, size } = yield* openImage(source);
  const { availableWidth, framed } = framePreview(image.autoOrient(), size, spec);
  const resized = framed.resize({ kernel: 'lanczos3', width: Number.min(spec.width, availableWidth), withoutEnlargement: true });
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

/**
 * Preview renderer that decodes images in the Worker with purejsimage.
 */
export class ImagePreviewRenderer implements PreviewRenderer {
  /**
   * Reads the displayed dimensions of an original.
   */
  inspect(source: RangeImageSource) {
    return Effect.gen(function* () {
      const { size } = yield* openImage(source);

      return size;
    });
  }

  /**
   * Renders a preview under the shared codec permit; rendering is uninterruptible so codec memory is always released.
   */
  render(source: RangeImageSource, spec: PreviewSpec) {
    const rendered = renderPreview(source, spec).pipe(
      Effect.catchCause((cause) => {
        return Effect.fail(previewUnavailable(cause));
      }),
    );

    return codecPermit.withPermit(Effect.uninterruptible(rendered));
  }
}
