import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { createRequests, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Effect } from 'effect';

import { DownloadUrlRefused, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import { fetchOriginal, jpeg, ORIGINAL_URL, PREVIEW_URL, redirectTo } from '#tests/helpers/snapshot-file-fetching.ts';
import { fileSourceOver, originalBytes } from '#tests/helpers/snapshot-file-source.ts';

describe('Snapshot file addresses', () => {
  it.effect('delivers the preview from the preview host only as the preview variant', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      const source = yield* fileSourceOver(fetch.run);

      const preview = yield* source.download({
        url: PREVIEW_URL,
        variant: 'preview',
      });

      const original = yield* Effect.flip(
        source.download({
          url: PREVIEW_URL,
          variant: 'original',
        }),
      );

      assert.strictEqual(preview.mediaType, 'image/jpeg');
      assert.instanceOf(original, SnapshotDownloadRefusedError);
      deepStrictEqual(
        original.reason,
        DownloadUrlRefused.make({
          host: 'thumb.wikimedia.org',
          rejection: 'untrusted_host',
        }),
      );
    });
  });

  it.effect.each([
    {
      address: 'https://images.example.com/8324/photo.jpg',
      host: 'images.example.com',
      rejection: 'untrusted_host',
    },
    {
      address: 'http://upload.wikimedia.org/Photo_1.jpg',
      host: 'upload.wikimedia.org',
      rejection: 'non_https_url',
    },
    {
      address: 'https://user:secret@upload.wikimedia.org/Photo_1.jpg',
      host: 'upload.wikimedia.org',
      rejection: 'embedded_credentials',
    },
    {
      address: 'https://upload.wikimedia.org:8443/Photo_1.jpg',
      host: 'upload.wikimedia.org',
      rejection: 'nonstandard_port',
    },
    {
      address: 'https://169.254.169.254/latest/meta-data',
      host: '169.254.169.254',
      rejection: 'ip_address_host',
    },
    {
      address: 'https://[::1]/photo.jpg',
      host: '[::1]',
      rejection: 'ip_address_host',
    },
    {
      address: 'https://intranet/photo.jpg',
      host: 'intranet',
      rejection: 'non_public_host',
    },
  ])('refuses the address $address with $rejection before making a request', ({ address, host, rejection }) => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      const failure = yield* Effect.flip(fetchOriginal(fetch, address));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(
        failure.reason,
        DownloadUrlRefused.make({
          host,
          rejection,
        }),
      );
      assert.lengthOf(createRequests(fetch)(''), 0);
    });
  });

  it.effect.each([
    {
      host: 'evil.example.com',
      location: 'https://evil.example.com/photo.jpg',
      rejection: 'untrusted_host',
    },
    {
      host: '169.254.169.254',
      location: 'https://169.254.169.254/latest/meta-data',
      rejection: 'ip_address_host',
    },
    {
      host: 'upload.wikimedia.org',
      location: 'http://upload.wikimedia.org/photo.jpg',
      rejection: 'non_https_url',
    },
    {
      host: 'localhost',
      location: 'https://localhost/photo.jpg',
      rejection: 'non_public_host',
    },
  ])('refuses a redirect to $location with $rejection and never requests it', ({ host, location, rejection }) => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        if (url === ORIGINAL_URL) {
          return redirectTo(location);
        }

        return jpeg(originalBytes(10));
      });

      const failure = yield* Effect.flip(fetchOriginal(fetch));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(
        failure.reason,
        DownloadUrlRefused.make({
          host,
          rejection,
        }),
      );
      assert.lengthOf(createRequests(fetch)(''), 1);
    });
  });
});
