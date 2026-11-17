import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';
import { PreviewUnavailableError } from '../../application/errors.js';

const images = createImageLibrary({ codecs: [jpegCodec, pngCodec, webpCodec] });
const limits = {
  maxWidth: 8192,
  maxHeight: 8192,
  maxPixels: 20000000,
  maxInputBytes: 48 * 1024 * 1024,
  maxDecodedBytes: 96 * 1024 * 1024,
  maxFrames: 1,
};
// Keep at most one full codec pipeline active per isolate to bound peak memory.
let imageWork = Promise.resolve();
function exclusive(operation) {
  const task = imageWork.then(operation);
  imageWork = task.then(
    () => {},
    () => {},
  );
  return task;
}

// R2 ranges are buffered in bounded blocks, avoiding a request for every codec read.
function bufferedSource(source) {
  const blockSize = 1024 * 1024;
  const cache = new Map();
  return {
    size: source.size,
    async read(offset, length) {
      const amount = Math.min(length, source.size - offset);
      if (amount <= 0) return new Uint8Array();
      const start = Math.floor(offset / blockSize) * blockSize;
      if (amount > blockSize || offset + amount > start + blockSize)
        return source.read(offset, amount);
      if (!cache.has(start)) {
        const block = await source.read(
          start,
          Math.min(blockSize, source.size - start),
        );
        if (cache.size >= 2) cache.delete(cache.keys().next().value);
        cache.set(start, block);
      }
      return cache.get(start).subarray(offset - start, offset - start + amount);
    },
  };
}
function orientedDimensions(metadata) {
  const swapped = [5, 6, 7, 8].includes(metadata.orientation);
  return {
    width: swapped ? metadata.height : metadata.width,
    height: swapped ? metadata.width : metadata.height,
  };
}
function failure(cause) {
  return new PreviewUnavailableError(
    'Preview unavailable. The original image can still be downloaded.',
    { cause },
  );
}

export class ImagePreviewRenderer {
  async inspect(source) {
    try {
      const image = await images.open(bufferedSource(source), { limits });
      return orientedDimensions(await image.metadata());
    } catch (cause) {
      throw failure(cause);
    }
  }
  render(source, spec) {
    return exclusive(async () => {
      try {
        const input = await images.open(bufferedSource(source), { limits });
        const metadata = await input.metadata();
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
        const data = await (
          metadata.hasAlpha
            ? resized.png()
            : resized.jpeg({ quality: spec.quality, background: '#ffffff' })
        ).toBuffer();
        // Already-small files need no larger re-encode just to act as a preview.
        const fits =
          size.width <= spec.width &&
          (spec.view !== 'gallery' || size.height <= (spec.width * 5) / 4);
        if (fits && source.size <= data.length && source.size <= 256 * 1024)
          return { mime: metadata.mimeType, data: await source.read(0, source.size) };
        return { mime, data };
      } catch (cause) {
        throw failure(cause);
      }
    });
  }
}
