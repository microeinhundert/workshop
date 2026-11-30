import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { createRequests, scriptedFetch } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { ConfigProvider, Duration, Effect, Option, pipe, Schema, String } from 'effect';
import { TestClock } from 'effect/testing';

import { germanyFetch, openverseProviderOn, openverseSearchThrough, PARTIAL, REGISTERED, registeredFetch } from '#tests/helpers/openverse-search.ts';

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
      const kept = yield* Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown))(failure.cause);

      assert.deepStrictEqual([pipe(kept, String.includes('client-secret')), pipe(kept, String.includes('"_tag"'))], [false, true]);
    });
  });
});
