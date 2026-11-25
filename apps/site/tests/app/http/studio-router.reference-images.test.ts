import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option, String } from 'effect';

import { generationPath, type WireRef } from '#tests/helpers/addresses.ts';
import { keysUnder, storedBytes } from '#tests/helpers/bucket.ts';
import { completedStudio, CURRENT_VERSION } from '#tests/helpers/preview-requests.ts';
import { responseBytes } from '#tests/helpers/response-bodies.ts';
import { imageKey, imagePreviewPrefix } from '#tests/helpers/storage-keys.ts';

/**
 * Query of the tile preview the details show a reference at.
 */
const TILE_PREVIEW = `?view=tile&width=640&${CURRENT_VERSION}`;

/**
 * Path of one reference image file of a generation, its preview (`image`) or its original (`download`).
 */
const referencePath = (route: 'download' | 'image', ref: WireRef, imageNumber: number | string) => {
  return `${generationPath(route, ref)}/references/${imageNumber}`;
};

/**
 * The id of the first image the fixture user uploaded, the scene of the completed generation.
 */
const sceneImageId = (keys: readonly string[]) => {
  return Array.head(keys).pipe(Option.map(String.replace(imageKey(''), '')), Effect.fromOption);
};

describe('Reference image files', () => {
  it.effect('downloads the original scene of a generation as an attachment', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedStudio();
      const sceneId = yield* sceneImageId(keysUnder(fixture.bucket, imageKey('')));

      const response = yield* fixture.get(referencePath('download', ref, 1));

      const bytes = yield* responseBytes(response);
      const stored = yield* Effect.fromOption(storedBytes(fixture.bucket, imageKey(sceneId)));
      assert.deepStrictEqual(bytes, stored);
      assert.match(response.headers.get('content-disposition') ?? '', /^attachment; filename="?flux-reference\./u);
      assert.strictEqual(response.headers.get('cache-control'), 'private, no-store');
    });
  });

  it.effect('caches a reference preview with the image it was rendered from', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedStudio();
      const sceneId = yield* sceneImageId(keysUnder(fixture.bucket, imageKey('')));

      const response = yield* fixture.get(referencePath('image', ref, 1) + TILE_PREVIEW);

      assert.deepStrictEqual([response.status, response.headers.get('cache-control')], [200, 'private, max-age=31536000, immutable']);
      assert.deepStrictEqual(keysUnder(fixture.bucket, imagePreviewPrefix(sceneId)), [`${imagePreviewPrefix(sceneId)}v1/tile-640`]);
    });
  });

  it.effect('hides the references of a generation from another user', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedStudio();

      const response = yield* fixture.get(referencePath('download', ref, 1), {
        user: 'bob',
      });

      assert.strictEqual(response.status, 404);
    });
  });

  it.effect('rejects an image number that numbers no reference', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedStudio();

      const response = yield* fixture.get(referencePath('download', ref, '0'));

      assert.strictEqual(response.status, 400);
    });
  });
});
