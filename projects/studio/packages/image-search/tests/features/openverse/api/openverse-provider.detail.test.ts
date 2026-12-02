import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { createRequests, firstRequest, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { ConfigProvider, Effect, pipe, String } from 'effect';

import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { failureLabel } from '#tests/helpers/failure-label.ts';
import { ANONYMOUS, openverseFixture, openverseProviderOn, REGISTERED } from '#tests/helpers/openverse-search.ts';

/**
 * The snapshot id of the captured image.
 */
const IMAGE_ID = SnapshotIdSchema.make('openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c');

/**
 * Asks Openverse for the captured image's detail through a scripted `fetch` that answers with a status and a body.
 */
const detailThrough = Effect.fnUntraced(function* (body: string, status: number) {
  const fetch = scriptedFetch(answer(body, status));
  const provider = yield* openverseProviderOn(fetch);
  const detail = yield* provider.detail(IMAGE_ID).pipe(Effect.provideService(ConfigProvider.ConfigProvider, ANONYMOUS), Effect.result);

  return {
    detail,
    fetch,
  };
});

layer(NodeServices.layer)('Openverse provider detail', (it) => {
  it.effect('answers with the image as a detail: its attribution, its download variant and its preview, with no EXIF', () => {
    return Effect.gen(function* () {
      const text = yield* openverseFixture('image');

      const { detail } = yield* detailThrough(text, 200);
      const found = yield* Effect.fromResult(detail);

      assert.deepStrictEqual(
        [found.id, found.attribution, found.download, found.preview.url, found.exif, found.restrictions, found.uploadDate],
        [
          IMAGE_ID,
          '"Germany" by barnyz is licensed under CC BY-NC-ND 2.0. To view a copy of this license, visit https://creativecommons.org/licenses/by-nc-nd/2.0/.',
          {
            url: 'https://live.staticflickr.com/8324/8077601066_7a1057a810_b.jpg',
          },
          'https://api.openverse.org/v1/images/9070e62d-f73b-41f9-b7aa-28f35a5ee13c/thumb/',
          {},
          [],
          undefined,
        ],
      );
    });
  });

  it.effect('states the size of a download Openverse gives one of zero bytes or more, and drops only a negative size', () => {
    return Effect.gen(function* () {
      const text = yield* openverseFixture('image');

      const downloads = yield* Effect.forEach(
        ['2048', '-1'],
        Effect.fnUntraced(function* (filesize) {
          const { detail } = yield* detailThrough(pipe(text, String.replace('"filesize": null', `"filesize": ${filesize}`)), 200);
          const found = yield* Effect.fromResult(detail);

          return found.download;
        }),
        {
          concurrency: 1,
        },
      );

      const url = 'https://live.staticflickr.com/8324/8077601066_7a1057a810_b.jpg';

      assert.deepStrictEqual(downloads, [
        {
          bytes: 2048,
          url,
        },
        {
          url,
        },
      ]);
    });
  });

  it.effect('asks for the image by its UUID on /v1/images/<uuid>/', () => {
    return Effect.gen(function* () {
      const text = yield* openverseFixture('image');

      const { fetch } = yield* detailThrough(text, 200);

      assert.isTrue(pipe(firstRequest(fetch).url, String.startsWith('https://api.openverse.org/v1/images/9070e62d-f73b-41f9-b7aa-28f35a5ee13c/')));
    });
  });

  it.effect('asks as the registered client when its credentials are set', () => {
    return Effect.gen(function* () {
      const text = yield* openverseFixture('image');
      const fetch = scriptedFetch(answer(text, 200));
      const provider = yield* openverseProviderOn(fetch);

      yield* provider.detail(IMAGE_ID).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED), Effect.ignore);

      assert.strictEqual(createRequests(fetch)('auth_tokens').length, 1);
    });
  });

  it.effect('fails not found, naming the id, for an image Openverse does not hold', () => {
    return Effect.gen(function* () {
      const { detail } = yield* detailThrough('{"detail":"Not found."}', 404);
      const failure = yield* Effect.fromResult(detail).pipe(Effect.flip);

      assert.strictEqual(failureLabel(failure), `SnapshotNotFoundError: Openverse holds no photograph ${IMAGE_ID}`);
    });
  });

  it.effect('fails not found for an image that is no raster photograph', () => {
    return Effect.gen(function* () {
      const text = yield* openverseFixture('image');
      const { detail } = yield* detailThrough(pipe(text, String.replace('"filetype": "jpg"', '"filetype": "svg"')), 200);
      const failure = yield* Effect.fromResult(detail).pipe(Effect.flip);

      assert.strictEqual(failureLabel(failure), `SnapshotNotFoundError: Openverse holds no photograph ${IMAGE_ID}`);
    });
  });

  it.effect('reports a refusal to go faster as rate-limited, and a body it cannot read as an invalid response', () => {
    return Effect.gen(function* () {
      const limited = yield* detailThrough('', 429);
      const unreadable = yield* detailThrough('not json', 200);
      const first = yield* Effect.fromResult(limited.detail).pipe(Effect.flip);
      const second = yield* Effect.fromResult(unreadable.detail).pipe(Effect.flip);

      assert.deepStrictEqual([failureLabel(first), failureLabel(second)], ['ProviderRateLimited', 'ProviderResponseInvalid']);
    });
  });
});
