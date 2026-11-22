import { assert, describe, it } from '@effect/vitest';
import { png } from '@studio/test-kit/png-images.ts';
import { forgetCalls, recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, Option, Struct } from 'effect';

import { generationPath, ORIGIN, type WireRef } from '#tests/helpers/addresses.ts';
import { keysUnder } from '#tests/helpers/bucket.ts';
import { dimensionsOf, metadataOf } from '#tests/helpers/image-inspection.ts';
import { errorAnswer, responseBytes, responseText } from '#tests/helpers/response-bodies.ts';
import { previewPrefix } from '#tests/helpers/storage-keys.ts';
import { reviseGeneration } from '#tests/helpers/stored-records.ts';
import { studio, type StudioOptions } from '#tests/helpers/studio-fixture.ts';

/**
 * Preview route of a generation with an optional query.
 */
const previewPath = (ref: WireRef, query = '') => {
  return generationPath('image', ref) + query;
};

/**
 * Query of a preview at the smallest supported width, without a view.
 */
const NARROW_PREVIEW = '?width=320';

/**
 * Query of a gallery thumbnail at the smallest supported width.
 */
const GALLERY_THUMBNAIL = '?view=gallery&width=320';

/**
 * A large uncompressed result, for tests about resizing and the bytes a preview saves.
 */
const LARGE_RESULT = png({
  compression: 0,
  height: 1200,
  width: 1600,
});

/**
 * Bytes that no image decoder accepts.
 */
const UNDECODABLE_RESULT = new Uint8Array([1, 2, 3]);

/**
 * Completes a generation, by default with a small result.
 */
const completed = Effect.fn('completed')(function* (options: StudioOptions = {}) {
  const fixture = yield* studio(options);
  const { ref } = yield* fixture.completed;

  return {
    fixture,
    ref,
  };
});

/**
 * Requests a narrow preview of a completed generation again with the ETag of a first response, as the given user.
 */
const revalidatedPreview = Effect.fn('revalidatedPreview')(function* (user?: string) {
  const { fixture, ref } = yield* completed();
  const first = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));
  const etag = yield* Effect.fromOption(Option.fromNullishOr(first.headers.get('etag')));

  return yield* fixture.get(previewPath(ref, NARROW_PREVIEW), {
    headers: {
      'if-none-match': etag,
    },
    user,
  });
});

describe('Resized private image previews', () => {
  it.effect('serves a genuinely resized gallery thumbnail', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({
        result: LARGE_RESULT,
      });

      const response = yield* fixture.get(previewPath(ref, GALLERY_THUMBNAIL));

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual(dimensionsOf(bytes), [320, 400]);
    });
  });

  it.effect('preserves the complete image aspect ratio in detail previews', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({
        result: LARGE_RESULT,
      });

      const response = yield* fixture.get(previewPath(ref, '?view=detail&width=640'));

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual(dimensionsOf(bytes), [640, 480]);
    });
  });

  it.effect('transfers fewer preview bytes than a large original', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({
        result: LARGE_RESULT,
      });

      const response = yield* fixture.get(previewPath(ref, GALLERY_THUMBNAIL));

      const bytes = yield* responseBytes(response);
      assert.isBelow(bytes.byteLength, fixture.state.result.byteLength / 10);
    });
  });

  it.effect('keeps explicit downloads byte-for-byte identical to the original', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      yield* fixture.get(previewPath(ref, GALLERY_THUMBNAIL));

      const response = yield* fixture.get(generationPath('download', ref));

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual(bytes, fixture.state.result);
    });
  });

  it.effect('keeps the original download MIME type', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();

      const response = yield* fixture.get(generationPath('download', ref));

      assert.strictEqual(response.headers.get('content-type'), 'image/png');
    });
  });

  it.effect('does not upscale a small source', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({
        result: png({
          height: 400,
          width: 300,
        }),
      });

      const response = yield* fixture.get(previewPath(ref, '?view=detail&width=2048'));

      const bytes = yield* responseBytes(response);
      const metadata = yield* metadataOf(bytes);
      assert.deepStrictEqual([metadata.width, metadata.height], [300, 400]);
    });
  });

  it.effect('keeps an already-small original when re-encoding would increase bytes', () => {
    return Effect.gen(function* () {
      const data = png({
        height: 400,
        width: 300,
      });

      const { fixture, ref } = yield* completed({
        result: data,
      });

      const response = yield* fixture.get(previewPath(ref, '?view=detail&width=640'));

      const bytes = yield* responseBytes(response);
      assert.isAtMost(bytes.byteLength, data.length);
    });
  });

  it.effect('resizes a stored generation that has no saved input', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      yield* reviseGeneration(fixture, ref, (record) => {
        return Struct.omit(record, ['input']);
      });

      const response = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

      assert.strictEqual(response.status, 200);
    });
  });

  it.effect.each([
    {
      message: 'Use gallery or detail preview with a numeric width',
      query: '?width=',
    },
    {
      message: 'Use gallery or detail preview with a numeric width',
      query: '?width=0x1E0',
    },
    {
      message: 'Use gallery or detail preview with a numeric width',
      query: '?width=320px',
    },
    {
      message: 'Use gallery or detail preview with a numeric width',
      query: '?view=untrusted',
    },
    {
      message: 'Unsupported preview width',
      query: '?view=gallery&width=1536',
    },
  ])('answers the preview query $query with a 400 and its JSON error body', ({ message, query }) => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();

      const response = yield* fixture.get(previewPath(ref, query));

      const answer = yield* errorAnswer(response);
      assert.deepStrictEqual(answer, {
        body: {
          error: message,
        },
        status: 400,
      });
    });
  });

  it.effect('does not contact BFL when a preview is requested', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      forgetCalls(fixture.fetch);

      yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

      assert.lengthOf(recordedCalls(fixture.fetch), 0);
    });
  });

  it.effect('requests private browser revalidation for previews', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();

      const response = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

      assert.strictEqual(response.headers.get('cache-control'), 'private, no-cache');
    });
  });

  it.effect('avoids resending unchanged preview bytes using ETags', () => {
    return Effect.gen(function* () {
      const response = yield* revalidatedPreview();

      assert.strictEqual(response.status, 304);
    });
  });

  it.effect('returns no body for a revalidated preview', () => {
    return Effect.gen(function* () {
      const response = yield* revalidatedPreview();

      const bytes = yield* responseBytes(response);
      assert.strictEqual(bytes.byteLength, 0);
    });
  });

  it.effect('checks ownership before serving a cached variant or returning 304', () => {
    return Effect.gen(function* () {
      const response = yield* revalidatedPreview('bob');

      assert.strictEqual(response.status, 404);
    });
  });

  it.effect('purges variants and dimension metadata on generation deletion', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      yield* fixture.get(previewPath(ref, NARROW_PREVIEW));
      yield* fixture.get(generationPath('results', ref));

      yield* fixture.tool('compose_delete_generation', ref);

      assert.lengthOf(keysUnder(fixture.bucket, previewPrefix(ref)), 0);
    });
  });

  it.effect('leaves originals downloadable if the image cannot be decoded for preview', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({
        result: UNDECODABLE_RESULT,
      });

      yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

      const response = yield* fixture.get(generationPath('download', ref));

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual(bytes, UNDECODABLE_RESULT);
    });
  });

  it.effect('does not silently transfer the full original when preview decoding fails', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed({
        result: UNDECODABLE_RESULT,
      });

      const response = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

      assert.strictEqual(response.status, 503);
    });
  });

  it.effect('includes responsive image candidates in detail markup', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();

      const response = yield* fixture.get(generationPath('results', ref));

      const html = yield* responseText(response);
      assert.match(html, /srcset="[^"]*width=320 320w[^"]*width=2048 2048w/u);
    });
  });

  it.effect('uses gallery-sized links in the generation descriptor', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();

      const { generations } = yield* fixture.tool('compose_generations');

      const card = yield* Effect.fromOption(Array.head(generations));
      assert.strictEqual(card.imageUrl, `${ORIGIN}${previewPath(ref)}?view=gallery&width=480`);
    });
  });
});
