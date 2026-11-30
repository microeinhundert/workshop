import { assert, layer } from '@effect/vitest';
import { MAX_ORIGINAL_BYTES } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import { type FetchStub, respondWith } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Array, ConfigProvider, Effect, Function, Option, pipe, Predicate, String } from 'effect';
import { Digest } from 'effect/crypto';

import { DownloadHttpFailure, DownloadMediaTypeRefused, DownloadTooLarge, SnapshotDownloadFailedError, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import { fetchOriginal, jpeg, ORIGINAL_URL, redirectTo } from '#tests/helpers/snapshot-file-fetching.ts';
import { originalBytes, sha256Hex } from '#tests/helpers/snapshot-file-source.ts';

/**
 * Runs a download with the Wikimedia user agent configured.
 */
const withUserAgent = Effect.provideService(
  ConfigProvider.ConfigProvider,
  ConfigProvider.fromUnknown({
    WIKIMEDIA_USER_AGENT: 'studio-tests/1.0',
  }),
);

/**
 * The `User-Agent` and `Api-User-Agent` of the first request the fetch stub got whose URL starts with the prefix.
 */
const requestHeaders = (fetch: FetchStub, prefix: string) => {
  const sent = Array.findFirst(recordedCalls(fetch), ([input, init]) => {
    return pipe(new Request(input).url, String.startsWith(prefix)) && Predicate.isNotUndefined(init);
  });

  return Option.match(sent, {
    onNone: Function.constant([]),
    onSome: ([input, init]) => {
      const headers = new Request(input, init).headers;

      return [headers.get('user-agent'), headers.get('api-user-agent')];
    },
  });
};

layer(Digest.layerWebCrypto)('Snapshot file source', (it) => {
  it.effect('delivers the original byte for byte: its SHA-256 matches the source, with the declared media type', () => {
    return Effect.gen(function* () {
      const source = originalBytes(300_000);

      const file = yield* fetchOriginal(
        respondWith(() => {
          return jpeg(source);
        }),
      );

      const delivered = yield* sha256Hex(file.bytes);
      const served = yield* sha256Hex(source);

      assert.strictEqual(delivered, served);
      assert.strictEqual(file.mediaType, 'image/jpeg');
    });
  });

  it.effect('follows a redirect that stays on an allowed host', () => {
    return Effect.gen(function* () {
      const source = originalBytes(1000);

      const file = yield* fetchOriginal(
        respondWith((url) => {
          if (url === ORIGINAL_URL) {
            return redirectTo('https://upload.wikimedia.org/moved/Photo_1.jpg');
          }

          return jpeg(source);
        }),
      );

      const delivered = yield* sha256Hex(file.bytes);
      const served = yield* sha256Hex(source);

      assert.strictEqual(delivered, served);
    });
  });

  it.effect('fails a redirect loop past the hop limit with its HTTP diagnostic', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        fetchOriginal(
          respondWith(() => {
            return redirectTo(ORIGINAL_URL);
          }),
        ),
      );

      assert.instanceOf(failure, SnapshotDownloadFailedError);
      assert.deepStrictEqual(
        failure.reason,
        DownloadHttpFailure.make({
          status: 302,
        }),
      );
    });
  });

  it.effect('fails an error status of the provider as not delivered', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        fetchOriginal(
          respondWith(() => {
            return new Response('missing', {
              status: 404,
            });
          }),
        ),
      );

      assert.instanceOf(failure, SnapshotDownloadFailedError);
      assert.deepStrictEqual(
        failure.reason,
        DownloadHttpFailure.make({
          status: 404,
        }),
      );
    });
  });

  it.effect.each([
    {
      contentType: 'text/html',
    },
    {
      contentType: 'image/svg+xml',
    },
    {
      contentType: 'image/gif',
    },
  ])('refuses a file the provider declares as $contentType', ({ contentType }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        fetchOriginal(
          respondWith(() => {
            return new Response(originalBytes(10), {
              headers: {
                'content-type': contentType,
              },
            });
          }),
        ),
      );

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      assert.deepStrictEqual(failure.reason, DownloadMediaTypeRefused.make());
    });
  });

  it.effect('refuses a file without a declared media type', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        fetchOriginal(
          respondWith(() => {
            return new Response(originalBytes(10));
          }),
        ),
      );

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      assert.deepStrictEqual(failure.reason, DownloadMediaTypeRefused.make());
    });
  });

  it.effect('refuses a file whose declared length is over the cap without reading it', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        fetchOriginal(
          respondWith(() => {
            return new Response(originalBytes(10), {
              headers: {
                'content-length': `${MAX_ORIGINAL_BYTES + 1}`,
                'content-type': 'image/jpeg',
              },
            });
          }),
        ),
      );

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      assert.deepStrictEqual(failure.reason, DownloadTooLarge.make());
    });
  });

  it.effect('refuses a file that streams past the cap without declaring its length', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        fetchOriginal(
          respondWith(() => {
            return jpeg(new Uint8Array(MAX_ORIGINAL_BYTES + 1));
          }),
        ),
      );

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      assert.deepStrictEqual(failure.reason, DownloadTooLarge.make());
    });
  });

  it.effect('identifies the Studio to Wikimedia with the configured user agent', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      yield* fetchOriginal(fetch).pipe(withUserAgent);

      assert.deepStrictEqual(requestHeaders(fetch, ORIGINAL_URL), ['studio-tests/1.0', 'studio-tests/1.0']);
    });
  });
});
