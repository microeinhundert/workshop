import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Effect } from 'effect';

import { SnapshotDownloadConfigurationError } from '#src/shared/model/snapshot-download-failures.ts';
import { fetchOriginal, jpeg, ORIGINAL_URL, redirectTo, requestHeaders, withSettings } from '#tests/helpers/snapshot-file-fetching.ts';
import { originalBytes } from '#tests/helpers/snapshot-file-source.ts';

/**
 * The settings of a Worker that identifies the Studio to Wikimedia.
 */
const IDENTIFIED = withSettings({
  WIKIMEDIA_USER_AGENT: 'studio-tests/1.0',
});

/**
 * The headers of a request that carries the configured user agent.
 */
const IDENTIFYING = ['studio-tests/1.0', 'studio-tests/1.0'];

/**
 * The headers of a request that carries none.
 */
const ANONYMOUS = [null, null];

describe('Snapshot file identity', () => {
  it.effect('identifies the Studio to Wikimedia with the configured user agent, also as Api-User-Agent', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      yield* fetchOriginal(fetch).pipe(IDENTIFIED);

      assert.deepStrictEqual(requestHeaders(fetch, ORIGINAL_URL), IDENTIFYING);
    });
  });

  it.effect('sends no header while the setting is not set', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      yield* fetchOriginal(fetch).pipe(withSettings({}));

      assert.deepStrictEqual(requestHeaders(fetch, ORIGINAL_URL), ANONYMOUS);
    });
  });

  it.effect('counts an empty setting as not set, as the configuration reads it, and sends no header', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      yield* fetchOriginal(fetch).pipe(
        withSettings({
          WIKIMEDIA_USER_AGENT: '',
        }),
      );

      assert.deepStrictEqual(requestHeaders(fetch, ORIGINAL_URL), ANONYMOUS);
    });
  });

  it.effect('fails with an error that names the setting when it is configured but unusable', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      const failure = yield* fetchOriginal(fetch).pipe(
        withSettings({
          WIKIMEDIA_USER_AGENT: 'Studio é',
        }),
        Effect.flip,
      );

      assert.instanceOf(failure, SnapshotDownloadConfigurationError);
      assert.include(failure.message, 'WIKIMEDIA_USER_AGENT');
    });
  });

  it.effect.each([
    {
      address: 'https://live.staticflickr.com/65535/photo_o.jpg',
    },
    {
      address: 'https://api.openverse.org/v1/images/00000000-0000-4000-8000-000000000001/thumb/',
    },
  ])('sends no user agent to $address, which is not a Wikimedia host', ({ address }) => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jpeg(originalBytes(10));
      });

      yield* fetchOriginal(fetch, address).pipe(IDENTIFIED);

      assert.deepStrictEqual(requestHeaders(fetch, address), ANONYMOUS);
    });
  });

  it.effect('sends no user agent to the allowed host a Wikimedia redirect leads to', () => {
    return Effect.gen(function* () {
      const target = 'https://live.staticflickr.com/moved/photo_o.jpg';

      const fetch = respondWith((url) => {
        if (url === ORIGINAL_URL) {
          return redirectTo(target);
        }

        return jpeg(originalBytes(10));
      });

      yield* fetchOriginal(fetch).pipe(IDENTIFIED);

      assert.deepStrictEqual([requestHeaders(fetch, ORIGINAL_URL), requestHeaders(fetch, target)], [IDENTIFYING, ANONYMOUS]);
    });
  });
});
