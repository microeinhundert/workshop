import { describe, it } from '@effect/vitest';
import { assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { Bytes, Effect, Match } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { dimensionsOf, metadataOf, openImage } from '#tests/helpers/image-inspection.ts';
import { png } from '#tests/helpers/png-images.ts';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';
import type { PreviewSpec } from '@/features/results/model/preview-spec';
import type { RangeImageSource } from '@/shared/model/stored-asset';

/**
 * EXIF APP1 segment that rotates a JPEG by 90 degrees (orientation 6).
 */
const ROTATING_EXIF = Uint8Array.of(255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0);

/**
 * Random-access preview source over in-memory bytes.
 */
const source = (data: Uint8Array) => {
  return {
    read: (offset: number, length: number) => {
      return Effect.succeed(data.subarray(offset, offset + length));
    },
    size: data.length,
  };
};

/**
 * Detail preview spec of a width; the renderer ignores the cache key, so any fixed key will do.
 */
const detailSpec = (width: number): PreviewSpec => {
  return { key: 'test-detail', quality: 80, view: 'detail', width };
};

/**
 * Renders a detail preview of the given bytes.
 */
const renderDetail = (bytes: Uint8Array, width: number) => {
  return new ImagePreviewRenderer().render(source(bytes), detailSpec(width));
};

/**
 * Source format a preview test encodes its input in.
 */
type SourceFormat = 'jpeg' | 'png' | 'webp';

/**
 * A decoded image.
 */
type DecodedImage = Effect.Success<ReturnType<typeof openImage>>;

/**
 * Encodes a decoded image in one format.
 */
const encode = (format: SourceFormat, input: DecodedImage) => {
  return Match.value(format).pipe(
    Match.when('png', () => {
      return Effect.promise(() => {
        return input.png().toBuffer();
      });
    }),
    Match.when('jpeg', () => {
      return Effect.promise(() => {
        return input.jpeg({ quality: 95 }).toBuffer();
      });
    }),
    Match.when('webp', () => {
      return Effect.promise(() => {
        return input.webp({ lossless: true }).toBuffer();
      });
    }),
    Match.exhaustive,
  );
};

/**
 * 800×400 JPEG whose EXIF orientation turns it into a 400×800 portrait.
 */
const rotatedJpeg = Effect.gen(function* () {
  const image = yield* openImage(png({ height: 400, width: 800 }));

  const jpeg = yield* Effect.promise(() => {
    return image.jpeg({ quality: 90 }).toBuffer();
  });

  return Bytes.concat([jpeg.subarray(0, 2), ROTATING_EXIF, jpeg.subarray(2)]);
});

describe('Portable hosted image processing', () => {
  it.effect.each<SourceFormat>(['jpeg', 'png', 'webp'])('resizes %s sources into a smaller JPEG preview', (format) => {
    return Effect.gen(function* () {
      const image = yield* openImage(png({ height: 600, width: 800 }));
      const bytes = yield* encode(format, image);
      deepStrictEqual(dimensionsOf((yield* renderDetail(bytes, 320)).data), [320, 240]);
    });
  });

  it.effect('preserves transparent pixels using an alpha-capable preview format', () => {
    return Effect.gen(function* () {
      const result = yield* renderDetail(png({ alpha: 96, height: 600, width: 800 }), 320);
      const metadata = yield* metadataOf(result.data);
      assertTrue(metadata.hasAlpha);
    });
  });

  it.effect('applies JPEG orientation before sizing a preview', () => {
    return Effect.gen(function* () {
      const bytes = yield* rotatedJpeg;
      deepStrictEqual(dimensionsOf((yield* renderDetail(bytes, 320)).data), [320, 640]);
    });
  });

  it.effect('handles a 4K source without sending its full pixel dimensions', () => {
    return Effect.gen(function* () {
      deepStrictEqual(dimensionsOf((yield* renderDetail(png({ height: 4096, width: 4096 }), 640)).data), [640, 640]);
    });
  });

  it.effect('reads a source within one storage block only once', () => {
    const bytes = png();
    const read = vi.fn<RangeImageSource['read']>(source(bytes).read);

    return Effect.gen(function* () {
      yield* new ImagePreviewRenderer().inspect({ read, size: bytes.length });
      expect(read).toHaveBeenCalledTimes(1);
    });
  });
});
