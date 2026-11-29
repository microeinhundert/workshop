import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { createRequests, respondWith } from '#src/features/http/lib/fetch-stub.ts';
import { stubClient } from '#src/features/http/lib/http-client-stub.ts';

describe('HTTP client stubs', () => {
  it.effect('sends the client requests through the stubbed fetch', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response('stubbed', {
          status: 202,
        });
      });

      const client = yield* stubClient(fetch.run);

      const response = yield* client.execute(HttpClientRequest.get('https://studio.test/status'));
      const text = yield* response.text;

      assert.deepStrictEqual([response.status, text], [202, 'stubbed']);
      assert.deepStrictEqual(
        Array.map(createRequests(fetch)(''), ({ url }) => {
          return url;
        }),
        ['https://studio.test/status'],
      );
    });
  });
});
