import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { neverAnswering, recordedCalls, scriptedFetch } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber, pipe, Predicate, String } from 'effect';
import { TestClock } from 'effect/testing';

import { ProviderRateLimited } from '#src/shared/model/snapshot-failures.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { ANONYMOUS, openverseSearchThrough, REGISTERED } from '#tests/helpers/openverse-search.ts';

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
 * A successful answer whose body breaks off while it is read.
 */
const brokenOff = scriptedFetch(() => {
  return Promise.resolve(
    new Response(
      new ReadableStream({
        start: (controller) => {
          controller.error(new TypeError('connection reset'));
        },
      }),
      {
        status: 200,
      },
    ),
  );
});

layer(NodeServices.layer)('Openverse provider failures', (it) => {
  it.effect('reports a refusal to go faster as rate-limited, with the seconds Retry-After names', () => {
    return Effect.gen(function* () {
      const failure = yield* openverseSearchThrough(
        refusal(429, {
          'retry-after': '36269',
        }),
        ANONYMOUS,
      ).pipe(Effect.flip);

      deepStrictEqual(
        [failure.provider, failure.reason, failure.message],
        [
          'openverse',
          ProviderRateLimited.make({
            retryAfter: 36_269,
          }),
          'Openverse asked to slow down; try again shortly',
        ],
      );
    });
  });

  it.effect('ignores a Retry-After that is no whole number of seconds', () => {
    return Effect.gen(function* () {
      const failure = yield* openverseSearchThrough(
        refusal(429, {
          'retry-after': 'tomorrow',
        }),
        ANONYMOUS,
      ).pipe(Effect.flip);

      deepStrictEqual(failure.reason, ProviderRateLimited.make({}));
    });
  });

  it.effect('reports a server error as unavailable', () => {
    return Effect.gen(function* () {
      const failure = yield* openverseSearchThrough(refusal(503), ANONYMOUS).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, failure.message], ['ProviderUnavailable', 'Openverse answered with status 503']);
    });
  });

  it.effect('reports a request that could not be sent as unavailable, keeping its cause', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.reject(new TypeError('network down'));
      });

      const failure = yield* openverseSearchThrough(fetch, ANONYMOUS).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, Predicate.isNotUndefined(failure.cause)], ['ProviderUnavailable', true]);
    });
  });

  it.effect('reports a body that is no search answer as an invalid response, keeping its cause', () => {
    return Effect.gen(function* () {
      const failure = yield* openverseSearchThrough(scriptedFetch(answer('not json', 200)), ANONYMOUS).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, Predicate.isNotUndefined(failure.cause)], ['ProviderResponseInvalid', true]);
    });
  });

  it.effect.each([
    {
      name: 'search',
      settings: ANONYMOUS,
    },
    {
      name: 'token',
      settings: REGISTERED,
    },
  ])('reports a $name answer whose body breaks off as unavailable, keeping no request in its cause', ({ settings }) => {
    return Effect.gen(function* () {
      const failure = yield* openverseSearchThrough(brokenOff, settings).pipe(Effect.flip);

      assert.deepStrictEqual(
        [failure.reason._tag, failure.message, Predicate.hasProperty(failure.cause, 'request'), Predicate.hasProperty(failure.cause, 'message')],
        ['ProviderUnavailable', 'Openverse stopped answering before its response was read', false, true],
      );
    });
  });

  it.effect('fails as unavailable, in its own words, when Openverse does not answer in time', () => {
    return Effect.gen(function* () {
      const search = yield* openverseSearchThrough(neverAnswering(), ANONYMOUS).pipe(Effect.flip, Effect.forkChild);
      yield* TestClock.adjust(Duration.seconds(10));
      const failure = yield* Fiber.join(search);

      assert.deepStrictEqual([failure.reason._tag, failure.message], ['ProviderUnavailable', 'Openverse did not answer in time']);
    });
  });

  it.effect('fails naming the settings, and searches nothing, when Openverse refuses the client credentials', () => {
    return Effect.gen(function* () {
      const fetch = refusal(401);

      const failure = yield* openverseSearchThrough(fetch, REGISTERED).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, pipe(failure.message, String.includes('OPENVERSE_CLIENT_ID')), recordedCalls(fetch).length], ['ProviderNotConfigured', true, 1]);
    });
  });

  it.effect('reports a token request that is rate-limited as rate-limited', () => {
    return Effect.gen(function* () {
      const failure = yield* openverseSearchThrough(
        refusal(429, {
          'retry-after': '5',
        }),
        REGISTERED,
      ).pipe(Effect.flip);

      deepStrictEqual(
        failure.reason,
        ProviderRateLimited.make({
          retryAfter: 5,
        }),
      );
    });
  });

  it.effect('reports a token answer it cannot read as an invalid response', () => {
    return Effect.gen(function* () {
      const failure = yield* openverseSearchThrough(scriptedFetch(answer('{"access_token":""}', 200)), REGISTERED).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, failure.message], ['ProviderResponseInvalid', 'Openverse answered the token request with a response the finder cannot read']);
    });
  });

  it.effect('keeps no request, and so no client secret, in the cause of a token answer that is not JSON', () => {
    return Effect.gen(function* () {
      const failure = yield* openverseSearchThrough(scriptedFetch(answer('not json', 200)), REGISTERED).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, Predicate.hasProperty(failure.cause, 'request'), Predicate.hasProperty(failure.cause, 'message')], ['ProviderResponseInvalid', false, true]);
    });
  });
});
