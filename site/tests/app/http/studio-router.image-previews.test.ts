import { describe, it } from '@effect/vitest';
import { Array, Effect, Option, Struct } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath, ORIGIN, type WireRef } from '#tests/helpers/addresses.ts';
import { keysUnder, reviseJson } from '#tests/helpers/bucket.ts';
import { dimensionsOf, metadataOf } from '#tests/helpers/image-inspection.ts';
import { png } from '#tests/helpers/png-images.ts';
import { errorAnswer, responseBytes, responseText } from '#tests/helpers/response-bodies.ts';
import { jobRecord, previewPrefix } from '#tests/helpers/storage-keys.ts';
import { studio, type StudioOptions } from '#tests/helpers/studio-fixture.ts';
import { ImagePreviewRenderer } from '@/features/results/api/image-preview-renderer';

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
 * Completes a generation on the real preview renderer, by default with a small result.
 */
const completed = Effect.fn('completed')(function* (options: StudioOptions = {}) {
  const fixture = yield* studio({ previewRenderer: new ImagePreviewRenderer(), ...options });
  const { ref } = yield* fixture.completed;

  return { fixture, ref };
});

/**
 * ETag of a preview response, failing the test when it is missing.
 */
const etagOf = (response: Response) => {
  return Option.getOrThrowWith(Option.fromNullishOr(response.headers.get('etag')), () => {
    return new Error('The preview response has no ETag');
  });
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

  it.effect('resizes a stored generation that has no saved input', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();

      yield* reviseJson(fixture.bucket, jobRecord(ref), (record) => {
        return Struct.omit(record, ['input']);
      });

      expect((yield* fixture.get(previewPath(ref, '?width=320'))).status).toBe(200);
    });
  });

  it.effect.each([
    ['?width=', 'Use gallery or detail preview with a numeric width'],
    ['?width=0x1E0', 'Use gallery or detail preview with a numeric width'],
    ['?width=320px', 'Use gallery or detail preview with a numeric width'],
    ['?view=untrusted', 'Use gallery or detail preview with a numeric width'],
    ['?view=gallery&width=1536', 'Unsupported preview width'],
  ] as const)('answers the preview query %s with a 400 and its JSON error body', ([query, message]) => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      const answer = yield* Effect.flatMap(fixture.get(previewPath(ref, query)), errorAnswer);
      expect(answer).toStrictEqual({ body: { error: message }, status: 400 });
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

  it.effect('purges variants and dimension metadata on generation deletion', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      yield* fixture.get(previewPath(ref, '?width=320'));
      yield* fixture.get(generationPath('results', ref));
      yield* fixture.tool('compose_delete_generation', ref);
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
      expect(card.imageUrl).toBe(`${ORIGIN}${previewPath(ref)}?view=gallery&width=480`);
    });
  });
});
