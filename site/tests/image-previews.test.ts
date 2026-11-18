import { describe, it } from '@effect/vitest';
import { assertTrue, deepStrictEqual } from '@effect/vitest/utils';
import { Bytes, Effect, Match, Option, Result, String, Struct } from 'effect';
import { createImageLibrary } from 'purejsimage/browser';
import { jpegCodec } from 'purejsimage/codecs/jpeg';
import { pngCodec } from 'purejsimage/codecs/png';
import { webpCodec } from 'purejsimage/codecs/webp';
import { expect, vi } from 'vite-plus/test';

import { imageDimensions } from '@/features/drafts/model/image-upload';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';
import type { PreviewSpec } from '@/features/results/model/preview-policy';

import { generationPath, jobKey, ORIGIN, previewPrefix, type WireRef } from './helpers/addresses.ts';
import { beforeFirstPut, keysUnder, reviseJson } from './helpers/bucket.ts';
import { png } from './helpers/images.ts';
import { type Studio, studio, type StudioOptions } from './helpers/studio.ts';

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
 * Body bytes of a response.
 */
const responseBytes = async (response: Response) => {
  return new Uint8Array(await response.arrayBuffer());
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
 * Completes a generation on a spied real preview renderer, by default with a large uncompressed result.
 */
const completed = async (options: StudioOptions = {}) => {
  const renderer = new ImagePreviewRenderer();
  const render = vi.spyOn(renderer, 'render');
  const inspect = vi.spyOn(renderer, 'inspect');
  const fixture = studio({ previewRenderer: renderer, result: png({ compression: 0, height: 1200, width: 1600 }), ...options });
  const { ref } = await fixture.completed();

  return { fixture, inspect, ref, render };
};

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
      return String.startsWith(previewPrefix(ref))(write.key) && !String.endsWith('/info')(write.key);
    },
    async () => {
      return await fixture.tool('compose_delete_generation', ref);
    },
  );
};

/**
 * Source format a preview test encodes its input in.
 */
type SourceFormat = 'jpeg' | 'png' | 'webp';

/**
 * Encodes a decoded image in one format.
 */
const encode = async (format: SourceFormat, input: Awaited<ReturnType<typeof CODECS.open>>) => {
  return await Match.value(format).pipe(
    Match.when('png', async () => {
      return await input.png().toBuffer();
    }),
    Match.when('jpeg', async () => {
      return await input.jpeg({ quality: 95 }).toBuffer();
    }),
    Match.when('webp', async () => {
      return await input.webp({ lossless: true }).toBuffer();
    }),
    Match.exhaustive,
  );
};

/**
 * 800×400 JPEG whose EXIF orientation turns it into a 400×800 portrait.
 */
const rotatedJpeg = async () => {
  const jpeg = await (await CODECS.open(png({ height: 400, width: 800 }))).jpeg({ quality: 90 }).toBuffer();

  return Bytes.concat([jpeg.subarray(0, 2), ROTATING_EXIF, jpeg.subarray(2)]);
};

describe('Resized private image previews', () => {
  it('serves a genuinely resized gallery thumbnail', async () => {
    const { fixture, ref } = await completed();
    const response = await fixture.get(previewPath(ref, '?view=gallery&width=320'));
    expect(dimensionsOf(await responseBytes(response))).toStrictEqual([320, 400]);
  });

  it('preserves the complete image aspect ratio in detail previews', async () => {
    const { fixture, ref } = await completed();
    const response = await fixture.get(previewPath(ref, '?view=detail&width=640'));
    expect(dimensionsOf(await responseBytes(response))).toStrictEqual([640, 480]);
  });

  it('transfers fewer preview bytes than a large original', async () => {
    const { fixture, ref } = await completed();
    const response = await fixture.get(previewPath(ref, '?view=gallery&width=320'));
    expect((await response.arrayBuffer()).byteLength).toBeLessThan(fixture.state.result.byteLength / 10);
  });

  it('keeps explicit downloads byte-for-byte identical to the original', async () => {
    const { fixture, ref } = await completed();
    await fixture.get(previewPath(ref, '?view=gallery&width=320'));
    await expect(responseBytes(await fixture.get(generationPath('download', ref)))).resolves.toStrictEqual(fixture.state.result);
  });

  it('keeps the original download MIME type', async () => {
    const { fixture, ref } = await completed();
    expect((await fixture.get(generationPath('download', ref))).headers.get('content-type')).toBe('image/png');
  });

  it('does not upscale a small source', async () => {
    const { fixture, ref } = await completed({ result: png({ height: 400, width: 300 }) });
    const response = await fixture.get(previewPath(ref, '?view=detail&width=2048'));
    const metadata = await (await CODECS.open(await responseBytes(response))).metadata();
    expect([metadata.width, metadata.height]).toStrictEqual([300, 400]);
  });

  it('keeps an already-small original when re-encoding would increase bytes', async () => {
    const data = png({ height: 400, width: 300 });
    const { fixture, ref } = await completed({ result: data });
    const response = await fixture.get(previewPath(ref, '?view=detail&width=640'));
    expect((await response.arrayBuffer()).byteLength).toBeLessThanOrEqual(data.length);
  });

  it('resizes older stored generations without requiring a new job', async () => {
    const { fixture, ref } = await completed();
    await reviseJson(fixture.bucket, jobKey(ref), (record) => {
      return Struct.omit(record, ['input']);
    });
    expect((await fixture.get(previewPath(ref, '?width=320'))).status).toBe(200);
  });

  it('does not contact BFL when a preview is requested', async () => {
    const { fixture, ref } = await completed();
    fixture.fetch.mockClear();
    await fixture.get(previewPath(ref, '?width=320'));
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('caches transformed variants instead of rendering them again', async () => {
    const { fixture, ref, render } = await completed();
    await fixture.get(previewPath(ref, '?width=320'));
    await fixture.get(previewPath(ref, '?width=320'));
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('caches source dimensions used for responsive detail markup', async () => {
    const { fixture, inspect, ref } = await completed();
    await fixture.get(generationPath('results', ref));
    await fixture.get(generationPath('results', ref));
    expect(inspect).toHaveBeenCalledTimes(1);
  });

  it('requests private browser revalidation for previews', async () => {
    const { fixture, ref } = await completed();
    expect((await fixture.get(previewPath(ref, '?width=320'))).headers.get('cache-control')).toBe('private, no-cache');
  });

  it('avoids resending unchanged preview bytes using ETags', async () => {
    const { fixture, ref } = await completed();
    const first = await fixture.get(previewPath(ref, '?width=320'));
    const response = await fixture.get(previewPath(ref, '?width=320'), { headers: { 'if-none-match': etagOf(first) } });
    expect(response.status).toBe(304);
  });

  it('returns no body for a revalidated preview', async () => {
    const { fixture, ref } = await completed();
    const first = await fixture.get(previewPath(ref, '?width=320'));
    const response = await fixture.get(previewPath(ref, '?width=320'), { headers: { 'if-none-match': etagOf(first) } });
    expect((await response.arrayBuffer()).byteLength).toBe(0);
  });

  it('checks ownership before serving a cached variant or returning 304', async () => {
    const { fixture, ref } = await completed();
    const first = await fixture.get(previewPath(ref, '?width=320'));
    const response = await fixture.get(previewPath(ref, '?width=320'), { headers: { 'if-none-match': etagOf(first) }, user: 'bob' });
    expect(response.status).toBe(404);
  });

  it.each(['?width=999999', '?width=0', '?width=NaN', '?view=untrusted', '?view=gallery&width=2048'])('rejects unbounded or unsupported transform parameters %s', async (query) => {
    const { fixture, ref, render } = await completed();
    await fixture.get(previewPath(ref, query));
    expect(render).toHaveBeenCalledTimes(0);
  });

  it('purges variants and dimension metadata on generation deletion', async () => {
    const { fixture, ref } = await completed();
    await fixture.get(previewPath(ref, '?width=320'));
    await fixture.get(generationPath('results', ref));
    await fixture.tool('compose_delete_generation', ref);
    expect(keysUnder(fixture.bucket, previewPrefix(ref))).toHaveLength(0);
  });

  it('cannot serve a cached preview of a deleted generation', async () => {
    const { fixture, ref } = await completed();
    await fixture.get(previewPath(ref, '?width=320'));
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.get(previewPath(ref, '?width=320'))).status).toBe(404);
  });

  it('purges a variant written after deletion raced its cache write', async () => {
    const { fixture, ref } = await completed();
    deleteBeforeVariantWrite(fixture, ref);
    await fixture.get(previewPath(ref, '?width=320'));
    expect(keysUnder(fixture.bucket, previewPrefix(ref))).toHaveLength(0);
  });

  it('leaves originals downloadable if the image cannot be decoded for preview', async () => {
    const data = new Uint8Array([1, 2, 3]);
    const { fixture, ref } = await completed({ result: data });
    await fixture.get(previewPath(ref, '?width=320'));
    await expect(responseBytes(await fixture.get(generationPath('download', ref)))).resolves.toStrictEqual(data);
  });

  it('does not silently transfer the full original when preview decoding fails', async () => {
    const { fixture, ref } = await completed({ result: new Uint8Array([1, 2, 3]) });
    expect((await fixture.get(previewPath(ref, '?width=320'))).status).toBe(503);
  });

  it('includes responsive image candidates in detail markup', async () => {
    const { fixture, ref } = await completed();
    await expect((await fixture.get(generationPath('results', ref))).text()).resolves.toMatch(/srcset="[^"]*width=320 320w[^"]*width=2048 2048w/u);
  });

  it('uses gallery-sized links in the generation descriptor', async () => {
    const { fixture, ref } = await completed();
    expect((await fixture.tool('compose_generations')).generations[0].image_url).toBe(`${ORIGIN}${previewPath(ref)}?view=gallery&width=480`);
  });
});

describe('Portable hosted image processing', () => {
  it.effect.each<SourceFormat>(['jpeg', 'png', 'webp'])('resizes %s sources into a smaller JPEG preview', (format) => {
    return Effect.gen(function* () {
      const bytes = yield* Effect.promise(async () => {
        return await encode(format, await CODECS.open(png({ height: 600, width: 800 })));
      });

      deepStrictEqual(dimensionsOf((yield* renderDetail(bytes, 320)).data), [320, 240]);
    });
  });

  it.effect('preserves transparent pixels using an alpha-capable preview format', () => {
    return Effect.gen(function* () {
      const result = yield* renderDetail(png({ alpha: 96, height: 600, width: 800 }), 320);

      const metadata = yield* Effect.promise(async () => {
        return await (await CODECS.open(result.data)).metadata();
      });

      assertTrue(metadata.hasAlpha);
    });
  });

  it.effect('applies JPEG orientation before sizing a preview', () => {
    return Effect.gen(function* () {
      const bytes = yield* Effect.promise(rotatedJpeg);
      deepStrictEqual(dimensionsOf((yield* renderDetail(bytes, 320)).data), [320, 640]);
    });
  });

  it.effect('handles a 4K source without sending its full pixel dimensions', () => {
    return Effect.gen(function* () {
      deepStrictEqual(dimensionsOf((yield* renderDetail(png({ height: 4096, width: 4096 }), 640)).data), [640, 640]);
    });
  });
});
