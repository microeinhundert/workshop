import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { MAX_ORIGINAL_BYTES } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Effect } from 'effect';
import { Digest } from 'effect/crypto';

import { DownloadHttpFailure, DownloadMediaTypeRefused, DownloadTooLarge, DownloadTransportFailed, SnapshotDownloadFailedError, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import { bytesOf, fetchOriginal, jpeg, ORIGINAL_URL, redirectTo, streamedJpeg } from '#tests/helpers/snapshot-file-fetching.ts';
import { originalBytes, sha256Hex } from '#tests/helpers/snapshot-file-source.ts';

layer(Digest.layerWebCrypto)('Snapshot file source', (it) => {
  it.effect('delivers the original byte for byte: its SHA-256 matches the source, with the declared media type', () => {
    return Effect.gen(function* () {
      const source = originalBytes(300_000);

      const file = yield* fetchOriginal(
        respondWith(() => {
          return jpeg(source);
        }),
      );

      const bytes = yield* bytesOf(file);
      const delivered = yield* sha256Hex(bytes);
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

      const bytes = yield* bytesOf(file);
      const delivered = yield* sha256Hex(bytes);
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
      deepStrictEqual(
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
      deepStrictEqual(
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
      deepStrictEqual(failure.reason, DownloadMediaTypeRefused.make());
    });
  });

  it.effect.each([
    {
      length: '12.5',
    },
    {
      length: '-1',
    },
    {
      length: '',
    },
    {
      length: '0x10',
    },
    {
      length: '1e3',
    },
  ])('fails a file whose declared length is "$length", which is no number of bytes, as not delivered', ({ length }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        fetchOriginal(
          respondWith(() => {
            return new Response(originalBytes(10), {
              headers: {
                'content-length': length,
                'content-type': 'image/jpeg',
              },
            });
          }),
        ),
      );

      assert.instanceOf(failure, SnapshotDownloadFailedError);
      deepStrictEqual(failure.reason, DownloadTransportFailed.make());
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
      deepStrictEqual(failure.reason, DownloadMediaTypeRefused.make());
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
      deepStrictEqual(failure.reason, DownloadTooLarge.make());
    });
  });

  it.effect('cuts off a body that streams past the cap without declaring its length', () => {
    return Effect.gen(function* () {
      const file = yield* fetchOriginal(
        respondWith(() => {
          return streamedJpeg(new Uint8Array(MAX_ORIGINAL_BYTES + 1));
        }),
      );

      const failure = yield* Effect.flip(bytesOf(file));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(failure.reason, DownloadTooLarge.make());
    });
  });
});
