import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { neverAnswering, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Duration, Effect, Fiber, pipe, Predicate, String } from 'effect';
import { TestClock } from 'effect/testing';

import { ProviderRateLimited } from '#src/shared/model/snapshot-failures.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { FLICKR_FAILURES, FLICKR_ON, flickrAnswers, flickrFetch, flickrSearchThrough, jsonText, TEST_KEY } from '#tests/helpers/flickr-search.ts';
import { onTestDay } from '#tests/helpers/snapshot-providers.ts';

/**
 * A refusal with a status and headers.
 */
const refusal = (
  status: number,
  headers: {
    readonly [key: string]: string;
  } = {},
) => {
  return scriptedFetch(() => {
    return Promise.resolve(
      new Response('', {
        headers,
        status,
      }),
    );
  });
};

/**
 * Searches while Flickr answers the licence list as usual and the search with a failure of its own.
 */
const searchFailingWith = Effect.fnUntraced(function* (search: string) {
  yield* onTestDay;

  const answers = yield* flickrAnswers();

  const fetch = flickrFetch({
    ...answers,
    'flickr.photos.search': search,
  });

  return yield* flickrSearchThrough(fetch, FLICKR_ON).pipe(Effect.flip);
});

layer(NodeServices.layer)('Flickr provider failures', (it) => {
  it.effect.each([
    {
      body: FLICKR_FAILURES.invalidKey,
      code: 100,
    },
    {
      body: FLICKR_FAILURES.loginFailed,
      code: 98,
    },
    {
      body: FLICKR_FAILURES.notLoggedIn,
      code: 99,
    },
  ])('reports Flickr refusing the key (error $code) as a configuration failure, without quoting what Flickr said', ({ body }) => {
    return Effect.gen(function* () {
      const failure = yield* searchFailingWith(body);

      assert.deepStrictEqual([failure.reason._tag, failure.message], ['ProviderNotConfigured', 'Flickr refused this Studio’s access, so its photographs are not searched.']);
    });
  });

  it.effect('reports an error of the service as unavailable', () => {
    return Effect.gen(function* () {
      const failure = yield* searchFailingWith(FLICKR_FAILURES.serviceUnavailable);

      assert.deepStrictEqual([failure.reason._tag, failure.message, failure.cause], ['ProviderUnavailable', 'Flickr could not answer just now, so its photographs are not searched.', { code: 105 }]);
    });
  });

  it.effect('never keeps the key in a failure it reports', () => {
    return Effect.gen(function* () {
      const failure = yield* searchFailingWith(FLICKR_FAILURES.invalidKey);

      const text = yield* jsonText([failure.message, failure.cause, failure.reason]);

      assert.isFalse(pipe(text, String.includes(TEST_KEY)));
    });
  });

  it.effect('reports a refusal to go faster as rate-limited, with the seconds Retry-After names', () => {
    return Effect.gen(function* () {
      const failure = yield* flickrSearchThrough(
        refusal(429, {
          'retry-after': '120',
        }),
        FLICKR_ON,
      ).pipe(Effect.flip);

      deepStrictEqual(
        [failure.provider, failure.reason, failure.message],
        [
          'flickr',
          ProviderRateLimited.make({
            retryAfter: 120,
          }),
          'Flickr asked to slow down; try again shortly',
        ],
      );
    });
  });

  it.effect('reports a server error as unavailable', () => {
    return Effect.gen(function* () {
      const failure = yield* flickrSearchThrough(refusal(503), FLICKR_ON).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, failure.message], ['ProviderUnavailable', 'Flickr answered with status 503']);
    });
  });

  it.effect('reports a request that could not be sent as unavailable, keeping a cause without the key', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.reject(new TypeError('network down'));
      });

      const failure = yield* flickrSearchThrough(fetch, FLICKR_ON).pipe(Effect.flip);

      const text = yield* jsonText(failure.cause);

      assert.deepStrictEqual([failure.reason._tag, Predicate.isNotUndefined(failure.cause), pipe(text, String.includes(TEST_KEY))], ['ProviderUnavailable', true, false]);
    });
  });

  it.effect('reports a body that is no answer as an invalid response, keeping its cause but not the request with the key', () => {
    return Effect.gen(function* () {
      const failure = yield* flickrSearchThrough(scriptedFetch(answer('not json', 200)), FLICKR_ON).pipe(Effect.flip);

      const text = yield* jsonText(failure.cause);

      assert.deepStrictEqual([failure.reason._tag, Predicate.isNotUndefined(failure.cause), Predicate.hasProperty(failure.cause, 'request'), pipe(text, String.includes(TEST_KEY))], ['ProviderResponseInvalid', true, false, false]);
    });
  });

  it.effect('reports a licence list with no licence it can classify as an invalid response, since a search would ask for every licence', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('{"licenses":{"license":[{"id":0,"name":"All Rights Reserved","url":""}]},"stat":"ok"}', 200));

      const failure = yield* flickrSearchThrough(fetch, FLICKR_ON).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, failure.message], ['ProviderResponseInvalid', 'Flickr listed no licence the finder can classify']);
    });
  });

  it.effect('fails as unavailable, in its own words, when Flickr does not answer in time', () => {
    return Effect.gen(function* () {
      const search = yield* flickrSearchThrough(neverAnswering(), FLICKR_ON).pipe(Effect.flip, Effect.forkChild);
      yield* TestClock.adjust(Duration.seconds(10));
      const failure = yield* Fiber.join(search);

      assert.deepStrictEqual([failure.reason._tag, failure.message], ['ProviderUnavailable', 'Flickr did not answer in time']);
    });
  });
});
