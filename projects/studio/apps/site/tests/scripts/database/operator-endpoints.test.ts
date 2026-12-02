import { assert, describe, it } from '@effect/vitest';
import { firstRequest, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { ConfigProvider, Effect } from 'effect';
import { HttpClient } from 'effect/http';

import { siteMigrationStatus } from '#scripts/database/operator-endpoints.ts';

/**
 * The environment of a hosted operator command with the given bypass token.
 */
const hostedEnvironment = (bypassToken: string) => {
  return ConfigProvider.fromUnknown({
    MIGRATION_TOKEN: 'migration-token',
    STUDIO_SITE_URL: 'https://studio.example.chatgpt.site',
    STUDIO_SITES_BYPASS_TOKEN: bypassToken,
  });
};

/**
 * The `OAI-Sites-Authorization` header the hosted status command sends for the given bypass token, to a Site that
 * answers with an empty migration status.
 */
const sentAuthorization = Effect.fn('sentAuthorization')(function* (bypassToken: string) {
  const fetch = respondWith(() => {
    return Response.json({
      applied: [],
      pending: [],
    });
  });

  const client = yield* stubClient(fetch.run);

  yield* siteMigrationStatus('hosted').pipe(Effect.provideService(HttpClient.HttpClient, client), Effect.provideService(ConfigProvider.ConfigProvider, hostedEnvironment(bypassToken)));

  return new Headers(firstRequest(fetch).init?.headers).get('oai-sites-authorization');
});

describe('Operator endpoints', () => {
  it.effect('sends the raw Sites bypass token as a Bearer credential', () => {
    return Effect.gen(function* () {
      const authorization = yield* sentAuthorization('sites-token');

      assert.strictEqual(authorization, 'Bearer sites-token');
    });
  });

  it.effect('sends a bypass token that already names its Bearer scheme with the scheme once', () => {
    return Effect.gen(function* () {
      const authorization = yield* sentAuthorization('Bearer sites-token');

      assert.strictEqual(authorization, 'Bearer sites-token');
    });
  });
});
