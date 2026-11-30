import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { createRequests } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { ConfigProvider, Duration, Effect, Option, String } from 'effect';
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
        area: Option.none(),
        continuation: Option.none(),
        query: 'Germany',
      };

      yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));
      yield* TestClock.adjust(Duration.seconds(36_000 - 60));
      yield* provider.search(search).pipe(Effect.provideService(ConfigProvider.ConfigProvider, REGISTERED));

      assert.strictEqual(createRequests(fetch)('auth_tokens').length, 2);
    });
  });
});
