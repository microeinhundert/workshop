import { describe, it } from '@effect/vitest';
import { assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Bytes, Effect, Match, Option, Result, String, Struct } from 'effect';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';
import { expect, vi } from 'vite-plus/test';

import { imageDimensions } from '@/features/drafts/model/image-upload';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';
import type { PreviewSpec } from '@/features/results/model/preview-policy';
import type { RangeImageSource } from '@/shared/model/ports';

import { generationPath, jobRecord, ORIGIN, previewPrefix, type WireRef } from './helpers/addresses.ts';
import { beforeFirstPut, keysUnder, reviseJson } from './helpers/bucket.ts';
import { png } from './helpers/images.ts';
import { type Studio, studio, type StudioOptions } from './helpers/studio.ts';
import { responseBytes, responseText } from './helpers/transport.ts';

/**
 * Image codecs that decode every format the renderer accepts.
 */
const CODECS = createImageLibrary({ codecs: [pngCodec, jpegCodec, webpCodec] });

/**
 * EXIF APP1 segment that rotates a JPEG by 90 degrees (orientation 6).
 */
const ROTATING_EXIF = Uint8Array.of(255, 225, 0, 34, 69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0);

/**
 * Preview route of a generation with an optional query.
 */
const previewPath = (ref: WireRef, query = '') => {
  return generationPath('image', ref) + query;
};

/**
 * Width and height of an encoded JPEG or PNG.
 */
const dimensionsOf = (bytes: Uint8Array) => {
  return Result.getOrThrow(imageDimensions(bytes, 'image/jpeg'));
};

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
 * A large uncompressed result, for tests about resizing and the bytes a preview saves.
 */
const LARGE_RESULT = png({ compression: 0, height: 1200, width: 1600 });

/**
 * Completes a generation on a spied real preview renderer, by default with a small result.
 */
const completed = Effect.fn('completed')(function* (options: StudioOptions = {}) {
  const renderer = new ImagePreviewRenderer();
  const render = vi.spyOn(renderer, 'render');
  const inspect = vi.spyOn(renderer, 'inspect');
  const fixture = yield* studio({ previewRenderer: renderer, ...options });
  const { ref } = yield* fixture.completed;

  return { fixture, inspect, ref, render };
});

/**
 * ETag of a preview response, failing the test when it is missing.
 */
const etagOf = (response: Response) => {
  return Option.getOrThrowWith(Option.fromNullishOr(response.headers.get('etag')), () => {
    return new Error('The preview response has no ETag');
  });
};

/**
 * Deletes the generation just before its first preview variant is cached.
 */
const deleteBeforeVariantWrite = (fixture: Studio, ref: WireRef) => {
  return beforeFirstPut(
    fixture.bucket,
    (write) => {
      return Effect.succeed(String.startsWith(previewPrefix(ref))(write.key) && !String.endsWith('/info')(write.key));
    },
    fixture.tool('compose_delete_generation', ref),
  );
};

/**
 * Source format a preview test encodes its input in.
 */
type SourceFormat = 'jpeg' | 'png' | 'webp';

/**
 * Decodes an encoded image for inspection or re-encoding.
 */
const openImage = (bytes: Uint8Array) => {
  return Effect.promise(() => {
    return CODECS.open(bytes);
  });
};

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
 * Metadata of an encoded image, such as its dimensions and alpha channel.
 */
const metadataOf = Effect.fn('metadataOf')(function* (bytes: Uint8Array) {
  const image = yield* openImage(bytes);

  return yield* Effect.promise(() => {
    return image.metadata();
  });
});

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

describe('Resized private image previews', () => {
  it.effect('serves a genuinely resized gallery thumbnail', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({ result: LARGE_RESULT });
      const response = yield* fixture.get(previewPath(ref, '?view=gallery&width=320'));
      const bytes = yield* responseBytes(response);
      expect(dimensionsOf(bytes)).toStrictEqual([320, 400]);
    });
  });

  it.effect('preserves the complete image aspect ratio in detail previews', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({ result: LARGE_RESULT });
      const response = yield* fixture.get(previewPath(ref, '?view=detail&width=640'));
      const bytes = yield* responseBytes(response);
      expect(dimensionsOf(bytes)).toStrictEqual([640, 480]);
    });
  });

  it.effect('transfers fewer preview bytes than a large original', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({ result: LARGE_RESULT });
      const response = yield* fixture.get(previewPath(ref, '?view=gallery&width=320'));
      expect((yield* responseBytes(response)).byteLength).toBeLessThan(fixture.state.result.byteLength / 10);
    });
  });

  it.effect('keeps explicit downloads byte-for-byte identical to the original', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      yield* fixture.get(previewPath(ref, '?view=gallery&width=320'));
      const response = yield* fixture.get(generationPath('download', ref));
      const bytes = yield* responseBytes(response);
      expect(bytes).toStrictEqual(fixture.state.result);
    });
  });

  it.effect('keeps the original download MIME type', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      expect((yield* fixture.get(generationPath('download', ref))).headers.get('content-type')).toBe('image/png');
    });
  });

  it.effect('does not upscale a small source', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({ result: png({ height: 400, width: 300 }) });
      const response = yield* fixture.get(previewPath(ref, '?view=detail&width=2048'));
      const bytes = yield* responseBytes(response);
      const metadata = yield* metadataOf(bytes);
      expect([metadata.width, metadata.height]).toStrictEqual([300, 400]);
    });
  });

  it.effect('keeps an already-small original when re-encoding would increase bytes', () => {
    return Effect.gen(function* () {
      const data = png({ height: 400, width: 300 });
      const { fixture, ref } = yield* completed({ result: data });
      const response = yield* fixture.get(previewPath(ref, '?view=detail&width=640'));
      expect((yield* responseBytes(response)).byteLength).toBeLessThanOrEqual(data.length);
    });
  });

  it.effect('resizes older stored generations without requiring a new job', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();

      yield* reviseJson(fixture.bucket, jobRecord(ref), (record) => {
        return Struct.omit(record, ['input']);
      });

      expect((yield* fixture.get(previewPath(ref, '?width=320'))).status).toBe(200);
    });
  });

  it.effect('does not contact BFL when a preview is requested', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      fixture.fetch.mockClear();
      yield* fixture.get(previewPath(ref, '?width=320'));
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('caches transformed variants instead of rendering them again', () => {
    return Effect.gen(function* () {
      const { fixture, ref, render } = yield* completed();
      yield* fixture.get(previewPath(ref, '?width=320'));
      yield* fixture.get(previewPath(ref, '?width=320'));
      expect(render).toHaveBeenCalledTimes(1);
    });
  });

  it.effect('caches source dimensions used for responsive detail markup', () => {
    return Effect.gen(function* () {
      const { fixture, inspect, ref } = yield* completed();
      yield* fixture.get(generationPath('results', ref));
      yield* fixture.get(generationPath('results', ref));
      expect(inspect).toHaveBeenCalledTimes(1);
    });
  });

  it.effect('requests private browser revalidation for previews', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      expect((yield* fixture.get(previewPath(ref, '?width=320'))).headers.get('cache-control')).toBe('private, no-cache');
    });
  });

  it.effect('avoids resending unchanged preview bytes using ETags', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      const first = yield* fixture.get(previewPath(ref, '?width=320'));
      const response = yield* fixture.get(previewPath(ref, '?width=320'), { headers: { 'if-none-match': etagOf(first) } });
      expect(response.status).toBe(304);
    });
  });

  it.effect('returns no body for a revalidated preview', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      const first = yield* fixture.get(previewPath(ref, '?width=320'));
      const response = yield* fixture.get(previewPath(ref, '?width=320'), { headers: { 'if-none-match': etagOf(first) } });
      expect((yield* responseBytes(response)).byteLength).toBe(0);
    });
  });

  it.effect('checks ownership before serving a cached variant or returning 304', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      const first = yield* fixture.get(previewPath(ref, '?width=320'));
      const response = yield* fixture.get(previewPath(ref, '?width=320'), { headers: { 'if-none-match': etagOf(first) }, user: 'bob' });
      expect(response.status).toBe(404);
    });
  });

  it.effect('rejects an unsupported width before rendering a preview', () => {
    return Effect.gen(function* () {
      const { fixture, ref, render } = yield* completed();
      const response = yield* fixture.get(previewPath(ref, '?width=999999'));
      expect([response.status, render.mock.calls.length]).toStrictEqual([400, 0]);
    });
  });

  it.effect('purges variants and dimension metadata on generation deletion', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      yield* fixture.get(previewPath(ref, '?width=320'));
      yield* fixture.get(generationPath('results', ref));
      yield* fixture.tool('compose_delete_generation', ref);
      expect(keysUnder(fixture.bucket, previewPrefix(ref))).toHaveLength(0);
    });
  });

  it.effect('cannot serve a cached preview of a deleted generation', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      yield* fixture.get(previewPath(ref, '?width=320'));
      yield* fixture.tool('compose_delete_generation', ref);
      expect((yield* fixture.get(previewPath(ref, '?width=320'))).status).toBe(404);
    });
  });

  it.effect('purges a variant written after deletion raced its cache write', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      deleteBeforeVariantWrite(fixture, ref);
      yield* fixture.get(previewPath(ref, '?width=320'));
      expect(keysUnder(fixture.bucket, previewPrefix(ref))).toHaveLength(0);
    });
  });

  it.effect('leaves originals downloadable if the image cannot be decoded for preview', () => {
    return Effect.gen(function* () {
      const data = new Uint8Array([1, 2, 3]);
      const { fixture, ref } = yield* completed({ result: data });
      yield* fixture.get(previewPath(ref, '?width=320'));
      const response = yield* fixture.get(generationPath('download', ref));
      const bytes = yield* responseBytes(response);
      expect(bytes).toStrictEqual(data);
    });
  });

  it.effect('does not silently transfer the full original when preview decoding fails', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({ result: new Uint8Array([1, 2, 3]) });
      expect((yield* fixture.get(previewPath(ref, '?width=320'))).status).toBe(503);
    });
  });

  it.effect('includes responsive image candidates in detail markup', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      const response = yield* fixture.get(generationPath('results', ref));
      const html = yield* responseText(response);
      expect(html).toMatch(/srcset="[^"]*width=320 320w[^"]*width=2048 2048w/u);
    });
  });

  it.effect('uses gallery-sized links in the generation descriptor', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      const { generations } = yield* fixture.tool('compose_generations');
      const card = yield* Effect.fromOption(Array.head(generations));
      expect(card.image_url).toBe(`${ORIGIN}${previewPath(ref)}?view=gallery&width=480`);
    });
  });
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
