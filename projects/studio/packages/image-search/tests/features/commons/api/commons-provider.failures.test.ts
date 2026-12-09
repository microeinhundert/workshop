import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { neverAnswering, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { ConfigProvider, Duration, Effect, Fiber, pipe, Predicate, String } from 'effect';
import { TestClock } from 'effect/testing';

import { ProviderRateLimited } from '#src/shared/model/snapshot-failures.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { biergartenFetch, CONFIGURED, searchThrough } from '#tests/helpers/commons-search.ts';

layer(NodeServices.layer)('Commons provider failures', (it) => {
  it.effect('fails naming the setting, and sends nothing, while the user agent is not configured', () => {
    return Effect.gen(function* () {
      const fetch = yield* biergartenFetch(String.trim);

      const failure = yield* searchThrough(fetch, ConfigProvider.fromUnknown({})).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, pipe(failure.message, String.includes('WIKIMEDIA_USER_AGENT')), recordedCalls(fetch).length], ['ProviderNotConfigured', true, 0]);
    });
  });

  it.effect('reports a refusal to go faster as rate-limited', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('', 429));

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      deepStrictEqual(failure.reason, ProviderRateLimited.make({}));
    });
  });

  it.effect('reports an answer it cannot read as an invalid response', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('{"error":{"code":"badvalue"}}', 200));

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.strictEqual(failure.reason._tag, 'ProviderResponseInvalid');
    });
  });

  it.effect('keeps no request in the cause of an answer that is not JSON', () => {
    return Effect.gen(function* () {
      const failure = yield* searchThrough(scriptedFetch(answer('not json', 200)), CONFIGURED).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, Predicate.hasProperty(failure.cause, 'request'), Predicate.hasProperty(failure.cause, 'message')], ['ProviderResponseInvalid', false, true]);
    });
  });

  it.effect('reports a server error as unavailable', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('', 503));

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.strictEqual(failure.reason._tag, 'ProviderUnavailable');
    });
  });

  it.effect('reports a request that could not be sent as unavailable', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.reject(new TypeError('network down'));
      });

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.strictEqual(failure.reason._tag, 'ProviderUnavailable');
    });
  });

  it.effect('reads the seconds to wait from a whole-number Retry-After header of a refusal', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.resolve(
          new Response('', {
            headers: {
              'retry-after': '30',
            },
            status: 429,
          }),
        );
      });

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      deepStrictEqual(
        failure.reason,
        ProviderRateLimited.make({
          retryAfter: 30,
        }),
      );
    });
  });

  it.effect('ignores a Retry-After header that is no whole number', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.resolve(
          new Response('', {
            headers: {
              'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT',
            },
            status: 429,
          }),
        );
      });

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      deepStrictEqual(failure.reason, ProviderRateLimited.make({}));
    });
  });

  it.effect('keeps the cause of a request that could not be sent', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.reject(new TypeError('network down'));
      });

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.isDefined(failure.cause);
    });
  });

  it.effect('fails as unavailable, in its own words, when Commons does not answer in time', () => {
    return Effect.gen(function* () {
      const fetch = neverAnswering();

      const search = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip, Effect.forkChild);
      yield* TestClock.adjust(Duration.seconds(10));
      const failure = yield* Fiber.join(search);

      assert.deepStrictEqual([failure.reason._tag, failure.message], ['ProviderUnavailable', 'Wikimedia Commons did not answer in time']);
    });
  });

  it.effect('reports a body that is no search answer as an invalid response, keeping its cause', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(answer('not json', 200));

      const failure = yield* searchThrough(fetch, CONFIGURED).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, Predicate.isNotUndefined(failure.cause)], ['ProviderResponseInvalid', true]);
    });
  });
});
