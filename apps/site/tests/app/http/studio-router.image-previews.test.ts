import { assert, describe, it } from '@effect/vitest';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { firstOf } from '@studio/test-kit/shared/lib/first-of.ts';
import { forgetCalls, recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Struct } from 'effect';

import { generationPath, ORIGIN } from '#tests/helpers/addresses.ts';
import { dimensionsOf, metadataOf } from '#tests/helpers/image-inspection.ts';
import { completedStudio, CURRENT_VERSION, NARROW_PREVIEW, previewPath } from '#tests/helpers/preview-requests.ts';
import { errorAnswer, responseBytes, responseText } from '#tests/helpers/response-bodies.ts';
import { reviseGeneration } from '#tests/helpers/stored-records.ts';

/**
 * Query of a tile thumbnail at the smallest supported width.
 */
const TILE_THUMBNAIL = `?view=tile&width=320&${CURRENT_VERSION}`;

/**
 * Time a case may take to decode and resize a large image. The work is CPU-bound, so a busy machine slows it far past
 * Vitest's default of five seconds; no case waits on the clock.
 */
const IMAGE_WORK_TIMEOUT = 30_000;

/**
 * A large uncompressed result, for tests about resizing and the bytes a preview saves.
 */
const LARGE_RESULT = png({
  compression: 0,
  height: 960,
  width: 1280,
});

/**
 * Bytes that no image decoder accepts.
 */
const UNDECODABLE_RESULT = new Uint8Array([1, 2, 3]);

describe(
  'Resized private image previews',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('serves a genuinely resized tile thumbnail that transfers fewer bytes than a large original', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio({
          result: LARGE_RESULT,
        });

        const response = yield* fixture.get(previewPath(ref, TILE_THUMBNAIL));

        const bytes = yield* responseBytes(response);
        assert.deepStrictEqual(dimensionsOf(bytes), [320, 400]);
        assert.isBelow(bytes.byteLength, fixture.state.result.byteLength / 10);
      });
    });

    it.effect('crops and resizes the tile of an original wider than its working copy', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio({
          result: png({
            height: 1500,
            width: 2000,
          }),
        });

        const response = yield* fixture.get(previewPath(ref, TILE_THUMBNAIL));

        const bytes = yield* responseBytes(response);
        assert.deepStrictEqual(dimensionsOf(bytes), [320, 400]);
      });
    });

    it.effect('preserves the complete image aspect ratio in detail previews', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio({
          result: LARGE_RESULT,
        });

        const response = yield* fixture.get(previewPath(ref, `?view=detail&width=960&${CURRENT_VERSION}`));

        const bytes = yield* responseBytes(response);
        assert.deepStrictEqual(dimensionsOf(bytes), [960, 720]);
      });
    });

    it.effect('keeps explicit downloads byte-for-byte identical to the original', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio();
        yield* fixture.get(previewPath(ref, TILE_THUMBNAIL));

        const response = yield* fixture.get(generationPath('download', ref));

        const bytes = yield* responseBytes(response);
        assert.deepStrictEqual(bytes, fixture.state.result);
      });
    });

    it.effect('keeps the original download MIME type', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio();

        const response = yield* fixture.get(generationPath('download', ref));

        assert.strictEqual(response.headers.get('content-type'), 'image/png');
      });
    });

    it.effect('does not upscale a small source', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio({
          result: png({
            height: 400,
            width: 300,
          }),
        });

        const response = yield* fixture.get(previewPath(ref, `?view=detail&width=2048&${CURRENT_VERSION}`));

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

        const { fixture, ref } = yield* completedStudio({
          result: data,
        });

        const response = yield* fixture.get(previewPath(ref, `?view=detail&width=960&${CURRENT_VERSION}`));

        const bytes = yield* responseBytes(response);
        assert.isAtMost(bytes.byteLength, data.length);
      });
    });

    it.effect('resizes a stored generation that has no saved input', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio();
        yield* reviseGeneration(fixture, ref, (record) => {
          return Struct.omit(record, ['input']);
        });

        const response = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

        assert.strictEqual(response.status, 200);
      });
    });

    it.effect.each([
      {
        message: 'Use the current preview version with a tile or detail view and a numeric width',
        query: `?width=&${CURRENT_VERSION}`,
      },
      {
        message: 'Use the current preview version with a tile or detail view and a numeric width',
        query: `?width=0x1E0&${CURRENT_VERSION}`,
      },
      {
        message: 'Use the current preview version with a tile or detail view and a numeric width',
        query: `?width=320px&${CURRENT_VERSION}`,
      },
      {
        message: 'Use the current preview version with a tile or detail view and a numeric width',
        query: `?view=untrusted&${CURRENT_VERSION}`,
      },
      {
        message: 'Unsupported preview width',
        query: `?view=tile&width=1536&${CURRENT_VERSION}`,
      },
      {
        message: 'Use the current preview version with a tile or detail view and a numeric width',
        query: '?width=320',
      },
      {
        message: 'Use the current preview version with a tile or detail view and a numeric width',
        query: '?width=320&version=v0',
      },
    ])('answers the preview query $query with a 400 and its JSON error body', ({ message, query }) => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio();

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
        const { fixture, ref } = yield* completedStudio();
        forgetCalls(fixture.fetch);

        yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

        assert.lengthOf(recordedCalls(fixture.fetch), 0);
      });
    });

    it.effect('leaves originals downloadable if the image cannot be decoded for preview', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio({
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
        const { fixture, ref } = yield* completedStudio({
          result: UNDECODABLE_RESULT,
        });

        const response = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

        assert.strictEqual(response.status, 503);
      });
    });

    it.effect('includes responsive image candidates in detail markup', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio();

        const response = yield* fixture.get(generationPath('results', ref));

        const html = yield* responseText(response);
        assert.match(html, /srcset="[^"]*width=960&amp;version=v1 960w[^"]*width=2048&amp;version=v1 2048w/u);
      });
    });

    it.effect('uses tile-sized links in the generation descriptor', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* completedStudio();

        const { generations } = yield* fixture.tool('compose_generations');

        const card = yield* firstOf(generations);
        assert.strictEqual(card.imageUrl, `${ORIGIN}${previewPath(ref)}?view=tile&width=640&${CURRENT_VERSION}`);
      });
    });
  },
);
