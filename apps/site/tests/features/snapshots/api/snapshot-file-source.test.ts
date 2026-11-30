import { assert, describe, it } from '@effect/vitest';
import { MAX_ORIGINAL_BYTES } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import { createRequests, type FetchStub, respondWith } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { Effect } from 'effect';

import { DownloadHttpFailure, DownloadMediaTypeRefused, DownloadTooLarge, DownloadUrlRefused, SnapshotDownloadFailedError, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import { fileSourceOver, originalBytes, sha256Hex } from '#tests/helpers/snapshot-file-source.ts';

/**
 * The Commons original every test downloads.
 */
const ORIGINAL_URL = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_1.jpg';

/**
 * The Commons preview the smaller variant downloads.
 */
const PREVIEW_URL = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Photo_1.jpg/1600px-Photo_1.jpg';

/**
 * A response that redirects to the given location.
 */
const redirectTo = (location: string) => {
  return new Response(null, {
    headers: {
      location,
    },
    status: 302,
  });
};

/**
 * A JPEG response of the given bytes.
 */
const jpeg = (bytes: Uint8Array) => {
  return new Response(bytes, {
    headers: {
      'content-type': 'image/jpeg',
    },
  });
};

/**
 * Fetches the original at the given address through the given `fetch` stub.
 */
const fetchOriginal = Effect.fnUntraced(function* (fetch: FetchStub, url: string = ORIGINAL_URL) {
  const source = yield* fileSourceOver(fetch.run);

  return yield* source.fetch({
    url,
    variant: 'original',
  });
});

describe('Snapshot file source', () => {
  it.effect('delivers the original byte for byte: its SHA-256 matches the source, with the declared media type', () => {
    return Effect.gen(function* () {
      const source = originalBytes(300_000);
      const file = yield* fetchOriginal(
        respondWith(() => {
          return jpeg(source);
        }),
      );

      assert.strictEqual(yield* sha256Hex(file.bytes), yield* sha256Hex(source));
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

      assert.strictEqual(yield* sha256Hex(file.bytes), yield* sha256Hex(source));
    });
  });

  it.effect('delivers the preview from the preview host only as the preview variant', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      const source = yield* fileSourceOver(fetch.run);
      const preview = yield* source.fetch({
        url: PREVIEW_URL,
        variant: 'preview',
      });

      const original = yield* Effect.flip(
        source.fetch({
          url: PREVIEW_URL,
          variant: 'original',
        }),
      );

      assert.strictEqual(preview.mediaType, 'image/jpeg');
      assert.instanceOf(original, SnapshotDownloadRefusedError);
      assert.deepStrictEqual(
        original.reason,
        DownloadUrlRefused.make({
          host: 'thumb.wikimedia.org',
          rejection: 'untrusted_host',
        }),
      );
    });
  });

  it.effect('refuses a host outside the allowlist before making a request', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      const failure = yield* Effect.flip(fetchOriginal(fetch, 'https://live.staticflickr.com/8324/photo.jpg'));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      assert.deepStrictEqual(
        failure.reason,
        DownloadUrlRefused.make({
          host: 'live.staticflickr.com',
          rejection: 'untrusted_host',
        }),
      );
      assert.lengthOf(createRequests(fetch)(''), 0);
    });
  });

  it.effect.each([
    {
      address: 'http://upload.wikimedia.org/Photo_1.jpg',
      rejection: 'non_https_url',
    },
    {
      address: 'https://user:secret@upload.wikimedia.org/Photo_1.jpg',
      rejection: 'embedded_credentials',
    },
    {
      address: 'https://upload.wikimedia.org:8443/Photo_1.jpg',
      rejection: 'nonstandard_port',
    },
    {
      address: 'https://169.254.169.254/latest/meta-data',
      rejection: 'ip_address_host',
    },
    {
      address: 'https://[::1]/photo.jpg',
      rejection: 'ip_address_host',
    },
    {
      address: 'https://intranet/photo.jpg',
      rejection: 'non_public_host',
    },
  ])('refuses the address $address with $rejection before making a request', ({ address, rejection }) => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      const failure = yield* Effect.flip(fetchOriginal(fetch, address));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      assert.strictEqual(failure.reason._tag, 'DownloadUrlRefused');
      assert.strictEqual(failure.reason._tag === 'DownloadUrlRefused' && failure.reason.rejection, rejection);
      assert.lengthOf(createRequests(fetch)(''), 0);
    });
  });

  it.effect.each([
    {
      location: 'https://evil.example.com/photo.jpg',
      rejection: 'untrusted_host',
    },
    {
      location: 'https://169.254.169.254/latest/meta-data',
      rejection: 'ip_address_host',
    },
    {
      location: 'http://upload.wikimedia.org/photo.jpg',
      rejection: 'non_https_url',
    },
    {
      location: 'https://localhost/photo.jpg',
      rejection: 'non_public_host',
    },
  ])('refuses a redirect to $location with $rejection and never requests it', ({ location, rejection }) => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        if (url === ORIGINAL_URL) {
          return redirectTo(location);
        }

        return jpeg(originalBytes(10));
      });

      const failure = yield* Effect.flip(fetchOriginal(fetch));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      assert.strictEqual(failure.reason._tag === 'DownloadUrlRefused' && failure.reason.rejection, rejection);
      assert.lengthOf(createRequests(fetch)(''), 1);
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
            return jpeg(originalBytes(MAX_ORIGINAL_BYTES + 1));
          }),
        ),
      );

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      assert.deepStrictEqual(failure.reason, DownloadTooLarge.make());
    });
  });
});
