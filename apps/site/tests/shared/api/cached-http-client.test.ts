import { assert, describe, it } from '@effect/vitest';
import { scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Option, Record, Ref } from 'effect';
import { type HttpClient, HttpClientRequest } from 'effect/http';

import { cachedClient } from '#src/shared/api/cached-http-client.ts';
import { isCacheableProviderBody } from '#src/shared/model/cacheable-provider-body.ts';
import { type MemoryResponseCache, memoryResponseCache } from '#tests/helpers/memory-response-cache.ts';

/**
 * A provider that answers every request with a JSON body and a status.
 */
const answering = (status: number, body = '{"results":[]}') => {
  return scriptedFetch(() => {
    return Promise.resolve(
      new Response(body, {
        headers: {
          'content-type': 'application/json',
        },
        status,
      }),
    );
  });
};

/**
 * A client of a stubbed provider that caches its GET requests in a memory cache.
 */
const cachedStub = Effect.fnUntraced(function* (status: number, body?: string) {
  const fetch = answering(status, body);
  const memory = yield* memoryResponseCache();
  const stub = yield* stubClient(fetch.run);

  return {
    client: stub.pipe(cachedClient(memory.cache, isCacheableProviderBody)),
    fetch,
    memory,
  };
});

/**
 * The body a client's answer to a request carries.
 */
const bodyOf = Effect.fnUntraced(function* (client: HttpClient.HttpClient, request: HttpClientRequest.HttpClientRequest) {
  const response = yield* client.execute(request);

  return yield* response.text;
});

/**
 * The `Cache-Control` of the response a memory cache keeps under a key.
 */
const cacheControlOf = Effect.fnUntraced(function* (memory: MemoryResponseCache, key: string) {
  const held = yield* Ref.get(memory.entries);

  return Option.map(Record.get(held, key), (response) => {
    return response.headers.get('cache-control');
  });
});

/**
 * A search request of the Openverse API.
 */
const SEARCH = HttpClientRequest.get('https://api.openverse.org/v1/images/', {
  urlParams: {
    page: '1',
  },
});

describe('Cached HTTP client', () => {
  it.effect('answers a repeated GET request from the cache with the body of the first answer', () => {
    return Effect.gen(function* () {
      const { client, fetch } = yield* cachedStub(200);

      const first = yield* bodyOf(client, SEARCH);
      const second = yield* bodyOf(client, SEARCH);

      assert.deepStrictEqual([first, second, recordedCalls(fetch).length], ['{"results":[]}', '{"results":[]}', 1]);
    });
  });

  it.effect('keeps a search answer for 10 minutes', () => {
    return Effect.gen(function* () {
      const { client, memory } = yield* cachedStub(200);

      yield* client.execute(SEARCH);
      const control = yield* cacheControlOf(memory, 'https://api.openverse.org/v1/images/?page=1');

      assert.deepStrictEqual(control, Option.some('public, max-age=600'));
    });
  });

  it.effect('keeps the answer about one photograph for 24 hours', () => {
    return Effect.gen(function* () {
      const { client, memory } = yield* cachedStub(200);

      yield* client.execute(HttpClientRequest.get('https://api.openverse.org/v1/images/9070e62d-f73b-41f9-b7aa-28f35a5ee13c/'));
      const control = yield* cacheControlOf(memory, 'https://api.openverse.org/v1/images/9070e62d-f73b-41f9-b7aa-28f35a5ee13c/');

      assert.deepStrictEqual(control, Option.some('public, max-age=86400'));
    });
  });

  it.effect('keeps no refusal: the next request reaches the provider again', () => {
    return Effect.gen(function* () {
      const { client, fetch } = yield* cachedStub(429);

      yield* client.execute(SEARCH);
      const answer = yield* client.execute(SEARCH);

      assert.deepStrictEqual([answer.status, recordedCalls(fetch).length], [429, 2]);
    });
  });

  it.effect('sends a request that is no GET every time, keeping nothing', () => {
    return Effect.gen(function* () {
      const { client, fetch, memory } = yield* cachedStub(200);
      const token = HttpClientRequest.post('https://api.openverse.org/v1/auth_tokens/token/');

      yield* client.execute(token);
      yield* client.execute(token);
      const held = yield* Ref.get(memory.entries);

      assert.deepStrictEqual([recordedCalls(fetch).length, Record.size(held)], [2, 0]);
    });
  });

  it.effect.each<{
    readonly body: string;
    readonly name: string;
  }>([
    {
      body: '{"error":{"code":"badvalue"}}',
      name: 'an answer that reports an error',
    },
    {
      body: 'not json',
      name: 'a body that is no JSON',
    },
    {
      body: '[1]',
      name: 'a body that is no object',
    },
  ])('keeps no 200 answer that is $name: the next request reaches the provider again', ({ body }) => {
    return Effect.gen(function* () {
      const { client, fetch, memory } = yield* cachedStub(200, body);

      yield* client.execute(SEARCH);
      const answer = yield* bodyOf(client, SEARCH);
      const held = yield* Ref.get(memory.entries);

      assert.deepStrictEqual([answer, recordedCalls(fetch).length, Record.size(held)], [body, 2, 0]);
    });
  });
});
