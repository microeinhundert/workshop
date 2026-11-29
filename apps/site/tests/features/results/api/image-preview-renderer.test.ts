import { assert, describe, it } from '@effect/vitest';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Bytes, Effect, Match, Option, Ref } from 'effect';
import type { Image } from 'purejsimage/browser';

import { ImagePreviewRenderer } from '#src/features/results/api/image-preview-renderer.ts';
import type { PreviewSpec } from '#src/features/results/model/preview-spec.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { PreviewKeySchema } from '#src/shared/model/preview-key.ts';
import { codecCall } from '#tests/helpers/codec-call.ts';
import { dimensionsOf, metadataOf, openImage } from '#tests/helpers/image-inspection.ts';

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
 * Random-access preview source over in-memory bytes that counts its reads.
 */
const countingSource = (data: Uint8Array, reads: Ref.Ref<number>) => {
  const { read, size } = source(data);

  return {
    read: (offset: number, length: number) => {
      return Ref.update(reads, (count) => {
        return count + 1;
      }).pipe(
        Effect.andThen(() => {
          return read(offset, length);
        }),
      );
    },
    size,
  };
};

/**
 * Detail preview spec of a width; the renderer ignores the cache key, so any fixed key will do.
 */
const detailSpec = (width: number): PreviewSpec => {
  return {
    key: PreviewKeySchema.make('test-detail'),
    quality: 80,
    view: 'detail',
    width,
  };
};

/**
 * A preview renderer on a fresh codec permit.
 */
const previewRenderer = Effect.map(CodecPermit.make, (permit) => {
  return new ImagePreviewRenderer(permit);
});

/**
 * Renders a detail preview of the given bytes.
 */
const renderDetail = (bytes: Uint8Array, width: number) => {
  return Effect.flatMap(previewRenderer, (renderer) => {
    return Effect.map(renderer.render(source(bytes), detailSpec(width), Effect.succeed(true)), Option.getOrThrow);
  });
};

/**
 * Source format a preview test encodes its input in.
 */
type SourceFormat = 'jpeg' | 'png' | 'webp';

/**
 * Encodes a decoded image in one format.
 */
const encode = (format: SourceFormat, input: Image) => {
  return Match.value(format).pipe(
    Match.when('png', () => {
      return codecCall(() => {
        return input.png().toBuffer();
      });
    }),
    Match.when('jpeg', () => {
      return codecCall(() => {
        return input
          .jpeg({
            quality: 95,
          })
          .toBuffer();
      });
    }),
    Match.when('webp', () => {
      return codecCall(() => {
        return input
          .webp({
            lossless: true,
          })
          .toBuffer();
      });
    }),
    Match.exhaustive,
  );
};

/**
 * 800×400 JPEG whose EXIF orientation turns it into a 400×800 portrait.
 */
const rotatedJpeg = Effect.gen(function* () {
  const image = yield* openImage(
    png({
      height: 400,
      width: 800,
    }),
  );

  const jpeg = yield* codecCall(() => {
    return image
      .jpeg({
        quality: 90,
      })
      .toBuffer();
  });

  return Bytes.concat([jpeg.subarray(0, 2), ROTATING_EXIF, jpeg.subarray(2)]);
});

describe('Image preview renderer', () => {
  it.effect.each<{
    readonly format: SourceFormat;
  }>([
    {
      format: 'jpeg',
    },
    {
      format: 'png',
    },
    {
      format: 'webp',
    },
  ])('resizes $format sources into a smaller JPEG preview', ({ format }) => {
    return Effect.gen(function* () {
      const image = yield* openImage(
        png({
          height: 600,
          width: 800,
        }),
      );

      const bytes = yield* encode(format, image);

      const preview = yield* renderDetail(bytes, 320);

      assert.deepStrictEqual(dimensionsOf(preview.data), [320, 240]);
    });
  });

  it.effect('preserves transparent pixels using an alpha-capable preview format', () => {
    return Effect.gen(function* () {
      const bytes = png({
        alpha: 96,
        height: 600,
        width: 800,
      });

      const preview = yield* renderDetail(bytes, 320);

      const metadata = yield* metadataOf(preview.data);
      assert.isTrue(metadata.hasAlpha);
    });
  });

  it.effect('applies JPEG orientation before sizing a preview', () => {
    return Effect.gen(function* () {
      const bytes = yield* rotatedJpeg;

      const preview = yield* renderDetail(bytes, 320);

      assert.deepStrictEqual(dimensionsOf(preview.data), [320, 640]);
    });
  });

  it.effect('handles a 4K source without sending its full pixel dimensions', () => {
    return Effect.gen(function* () {
      const bytes = png({
        height: 4096,
        width: 4096,
      });

      const preview = yield* renderDetail(bytes, 640);

      assert.deepStrictEqual(dimensionsOf(preview.data), [640, 640]);
    });
  });

  it.effect('renders nothing when the preview is no longer needed once the codec is free', () => {
    return Effect.gen(function* () {
      const renderer = yield* previewRenderer;
      const preview = yield* renderer.render(source(png()), detailSpec(320), Effect.succeed(false));

      assert.isTrue(Option.isNone(preview));
    });
  });

  it.effect('reads a source within one storage block only once', () => {
    return Effect.gen(function* () {
      const reads = yield* Ref.make(0);

      const renderer = yield* previewRenderer;
      yield* renderer.inspect(countingSource(png(), reads));

      const count = yield* Ref.get(reads);
      assert.strictEqual(count, 1);
    });
  });
});
