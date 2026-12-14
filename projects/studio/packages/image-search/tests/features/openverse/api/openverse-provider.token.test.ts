import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { createRequests, scriptedFetch } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Duration, Effect, Exit, Fiber, Function, MutableRef, Option, pipe, Predicate, String } from 'effect';
import { TestClock } from 'effect/testing';

import type { SnapshotProviderPort } from '#src/shared/model/snapshot-provider.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { germanyFetch, openverseFixture, openverseProviderOn, openverseSearchThrough, PARTIAL, REGISTERED, registeredFetch } from '#tests/helpers/openverse-search.ts';

/**
 * A `fetch` of a registered client whose first token request never answers; every later one, and every search, does.
 */
const hungOnce = Effect.fnUntraced(function* () {
  const answering = yield* registeredFetch();
  const hasHung = MutableRef.make(false);

  return scriptedFetch((input, init) => {
    if (pipe(new Request(input).url, String.includes('auth_tokens')) && !MutableRef.getAndSet(hasHung, true)) {
      return Promise.withResolvers<Response>().promise;
    }

    return answering.run(input, init);
  });
});

/**
 * The first page of `Germany` from a provider, as the registered client.
 */
const germanyFrom = (provider: SnapshotProviderPort) => {
  return provider
    .search({
      continuation: Option.none(),
      query: 'Germany',
    })
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));
};

layer(NodeServices.layer)('Openverse provider token', (it) => {
  it.effect('searches anonymously when only one of the two credentials is set', () => {
    return Effect.gen(function* () {
      const fetch = yield* germanyFetch(String.trim);

      yield* openverseSearchThrough(fetch, PARTIAL);

      assert.strictEqual(createRequests(fetch)('auth_tokens').length, 0);
    });
  });

  it.effect('asks for a new token once the last has nearly expired', () => {
    return Effect.gen(function* () {
      const fetch = yield* registeredFetch();

      const provider = yield* openverseProviderOn(fetch);

      const search = {
        continuation: Option.none(),
        query: 'Germany',
      };

      yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));
      yield* TestClock.adjust(Duration.seconds(36_000 - 60));
      yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));

      assert.strictEqual(createRequests(fetch)('auth_tokens').length, 2);
    });
  });

  it.effect('keeps no request, and so no client secret, in the cause of a token request that could not be sent', () => {
    return Effect.gen(function* () {
      const fetch = scriptedFetch(() => {
        return Promise.reject(new TypeError('network down'));
      });

      const failure = yield* openverseSearchThrough(fetch, REGISTERED).pipe(Effect.flip);

      assert.deepStrictEqual([Predicate.hasProperty(failure.cause, 'request'), Predicate.hasProperty(failure.cause, 'reason'), Predicate.hasProperty(failure.cause, 'kind') && failure.cause.kind === 'TransportError'], [false, false, true]);
    });
  });

  it.effect('keeps no request, and so no bearer token, in the cause of a search answer that is not JSON', () => {
    return Effect.gen(function* () {
      const fetch = yield* registeredFetch(Function.constant('not json'));

      const failure = yield* openverseSearchThrough(fetch, REGISTERED).pipe(Effect.flip);

      assert.deepStrictEqual([failure.reason._tag, Predicate.hasProperty(failure.cause, 'request'), Predicate.hasProperty(failure.cause, 'message')], ['ProviderResponseInvalid', false, true]);
    });
  });

  it.effect('gives a second search the token a first search asked for and then left', () => {
    return Effect.gen(function* () {
      const token = yield* openverseFixture('token');
      const captured = yield* openverseFixture('germany-search');
      const granted = Promise.withResolvers<Response>();

      const fetch = scriptedFetch((input) => {
        if (pipe(new Request(input).url, String.includes('auth_tokens'))) {
          return granted.promise;
        }

        return answer(captured, 200)();
      });

      const provider = yield* openverseProviderOn(fetch);

      const search = provider
        .search({
          continuation: Option.none(),
          query: 'Germany',
        })
        .pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));

      const first = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      const second = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      yield* Fiber.interrupt(first);
      const grant = yield* Effect.promise(answer(token, 200));
      granted.resolve(grant);
      const page = yield* Fiber.join(second);

      assert.deepStrictEqual([createRequests(fetch)('auth_tokens').length, Array.isReadonlyArrayNonEmpty(page.candidates)], [1, true]);
    });
  });

  it.effect('asks again once a hung token request ran out of time, though searches overlapped it throughout', () => {
    return Effect.gen(function* () {
      const fetch = yield* hungOnce();
      const provider = yield* openverseProviderOn(fetch);
      const search = germanyFrom(provider);

      const first = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      yield* TestClock.adjust(Duration.seconds(9));

      const second = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      yield* TestClock.adjust(Duration.seconds(9));

      const third = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      const asked = createRequests(fetch)('auth_tokens').length;
      assert.strictEqual(asked, 2);
      const page = yield* Fiber.join(third);

      const failures = yield* Effect.forEach([first, second], Fiber.await, {
        concurrency: 1,
      });

      assert.deepStrictEqual([Array.isReadonlyArrayNonEmpty(page.candidates), Array.every(failures, Exit.isFailure)], [true, true]);
    });
  });

  it.effect('asks again after every search waiting for a hung token request left', () => {
    return Effect.gen(function* () {
      const fetch = yield* hungOnce();
      const provider = yield* openverseProviderOn(fetch);
      const search = germanyFrom(provider);

      const first = yield* Effect.forkChild(search, {
        startImmediately: true,
      });

      yield* Fiber.interrupt(first);
      const page = yield* search;

      assert.deepStrictEqual([createRequests(fetch)('auth_tokens').length, Array.isReadonlyArrayNonEmpty(page.candidates)], [2, true]);
    });
  });
});
