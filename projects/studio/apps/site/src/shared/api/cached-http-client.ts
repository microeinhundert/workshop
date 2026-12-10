import { Duration, Effect, Function, Option, pipe, type Predicate, String } from 'effect';
import { Headers, HttpClient, type HttpClientError, type HttpClientRequest, HttpClientResponse, UrlParams } from 'effect/http';

import type { ResponseCachePort } from '#src/shared/api/response-cache.ts';
import { providerCacheLifetime } from '#src/shared/model/provider-cache-lifetime.ts';

/**
 * The content type of a cached answer when its provider names none.
 */
const DEFAULT_CONTENT_TYPE = 'application/json';

/**
 * What a client caches in and what it may keep there.
 */
interface ClientCache {
  readonly cache: ResponseCachePort;
  readonly isCacheable: Predicate.Predicate<string>;
}

/**
 * A GET request that goes through the cache: the cache, what may be kept in it, the key the request is cached under and
 * the request.
 */
interface CachedExchange extends ClientCache {
  readonly key: string;
  readonly request: HttpClientRequest.HttpClientRequest;
}

/**
 * The key a GET request is cached under: its address with its query, in the order the adapter wrote it.
 */
const keyOf = (request: HttpClientRequest.HttpClientRequest) => {
  return pipe(
    request.urlParams,
    UrlParams.toString,
    Option.liftPredicate(String.isNonEmpty),
    Option.match({
      onNone: Function.constant(request.url),
      onSome: (query) => {
        return `${request.url}?${query}`;
      },
    }),
  );
};

/**
 * The answer as a cacheable response: its body and content type, with a `Cache-Control` that lasts as long as its
 * request's lifetime.
 */
const cacheable = (key: string, body: string, contentType: Option.Option<string>) => {
  return new Response(body, {
    headers: {
      'cache-control': `public, max-age=${Duration.toSeconds(providerCacheLifetime(key))}`,
      'content-type': Option.getOrElse(contentType, Function.constant(DEFAULT_CONTENT_TYPE)),
    },
  });
};

/**
 * Keeps a successful answer whose body may be kept for the next request, and answers with it either way.
 */
const keepAnswer = Effect.fnUntraced(function* (exchange: CachedExchange, response: HttpClientResponse.HttpClientResponse) {
  const body = yield* response.text;
  const answer = cacheable(exchange.key, body, Headers.get(response.headers, 'content-type'));

  if (exchange.isCacheable(body)) {
    yield* exchange.cache.store(exchange.key, answer.clone());
  }

  return HttpClientResponse.fromWeb(exchange.request, answer);
});

/**
 * Keeps an answer that succeeded, and passes any other (a refusal, an error) through unread.
 */
const keepSuccess = (exchange: CachedExchange) => {
  return HttpClientResponse.matchStatus({
    '2xx': (response) => {
      return keepAnswer(exchange, response);
    },
    orElse: (response) => {
      return Effect.succeed(response);
    },
  });
};

/**
 * Answers a GET request from the cache, or sends it and keeps a successful answer for the next one.
 */
const answerFromCache = Effect.fnUntraced(function* (clientCache: ClientCache, send: Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError>, request: HttpClientRequest.HttpClientRequest) {
  const exchange: CachedExchange = {
    ...clientCache,
    key: keyOf(request),
    request,
  };

  const kept = yield* exchange.cache.lookup(exchange.key);

  if (Option.isSome(kept)) {
    return HttpClientResponse.fromWeb(request, kept.value);
  }

  const response = yield* send;

  return yield* keepSuccess(exchange)(response);
});

/**
 * An HTTP client whose GET requests go through a cache: a repeated request is answered from it for the lifetime its
 * address says ({@link providerCacheLifetime}), and every other request, a failed answer or a body the predicate
 * refuses passes through unkept.
 */
export const cachedClient = (cache: ResponseCachePort, isCacheable: Predicate.Predicate<string>) => {
  const clientCache: ClientCache = {
    cache,
    isCacheable,
  };

  return (client: HttpClient.HttpClient) => {
    return HttpClient.transform(client, (send, request) => {
      if (request.method !== 'GET') {
        return send;
      }

      return answerFromCache(clientCache, send, request);
    });
  };
};
