import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { generationPath, OWNER } from '#tests/helpers/addresses.ts';
import { keysUnder, removeStored } from '#tests/helpers/bucket.ts';
import { completedStudio, NARROW_PREVIEW, previewPath } from '#tests/helpers/preview-requests.ts';
import { responseBytes } from '#tests/helpers/response-bodies.ts';
import { previewPrefix, resultKey } from '#tests/helpers/storage-keys.ts';

/**
 * Requests a narrow preview of a completed generation again with the ETag of a first response, as the given user.
 */
const revalidatedPreview = Effect.fn('revalidatedPreview')(function* (user: string = OWNER) {
  const { fixture, ref } = yield* completedStudio();
  const first = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));
  const etag = yield* Effect.fromNullishOr(first.headers.get('etag'));

  return yield* fixture.get(previewPath(ref, NARROW_PREVIEW), {
    headers: {
      'if-none-match': etag,
    },
    user,
  });
});

describe('Cached private image previews', () => {
  it.effect('lets the browser keep a versioned preview without revalidating it', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedStudio();

      const response = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

      assert.strictEqual(response.headers.get('cache-control'), 'private, max-age=31536000, immutable');
    });
  });

  it.effect('serves a saved preview without reading the original', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedStudio();
      yield* fixture.get(previewPath(ref, NARROW_PREVIEW));
      yield* removeStored(fixture.bucket, resultKey(ref));

      const response = yield* fixture.get(previewPath(ref, NARROW_PREVIEW));

      assert.strictEqual(response.status, 200);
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
      const { fixture, ref } = yield* completedStudio();
      yield* fixture.get(previewPath(ref, NARROW_PREVIEW));
      yield* fixture.get(generationPath('results', ref));

      yield* fixture.tool('compose_delete_generation', ref);

      assert.lengthOf(keysUnder(fixture.bucket, previewPrefix(ref)), 0);
    });
  });
});
