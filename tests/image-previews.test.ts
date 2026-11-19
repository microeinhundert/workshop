import { describe, it } from '@effect/vitest';
import { Array, Effect, Option, String, Struct } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';

import { generationPath, jobRecord, ORIGIN, previewPrefix, type WireRef } from './helpers/addresses.ts';
import { beforeFirstPut, keysUnder, reviseJson } from './helpers/bucket.ts';
import { dimensionsOf, metadataOf } from './helpers/image-previews.ts';
import { png } from './helpers/images.ts';
import { type Studio, studio, type StudioOptions } from './helpers/studio.ts';
import { responseBytes, responseText } from './helpers/transport.ts';

/**
 * Preview route of a generation with an optional query.
 */
const previewPath = (ref: WireRef, query = '') => {
  return generationPath('image', ref) + query;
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
