import { Effect, Function, Layer, Option, Predicate } from 'effect';

import { ResponseCache, type ResponseCachePort } from '#src/shared/api/response-cache.ts';
import { io } from '#src/shared/lib/studio-io.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * The name of the cache that holds the provider responses.
 */
const CACHE_NAME = 'studio-provider-responses';

/**
 * The part of a cache the adapter reads and writes: an entry by its address.
 */
export interface CacheLike {
  readonly match: (key: string) => Promise<Response | undefined>;
  readonly put: (key: string, response: Response) => Promise<void>;
}

/**
 * The part of the Workers `caches` global the adapter reads: opening a named cache.
 */
export interface CacheStorageLike {
  readonly open: (name: string) => Promise<CacheLike>;
}

/**
 * A cache the storage opens.
 */
type OpenCache = Effect.Effect<CacheLike, StudioFailure>;

/**
 * The response kept under the key, if there is one.
 */
const lookupIn = Effect.fnUntraced(function* (openCache: OpenCache, key: string) {
  const cache = yield* openCache;

  const kept = yield* io(() => {
    return cache.match(key);
  });

  return Option.fromUndefinedOr(kept);
});

/**
 * Keeps the response under the key.
 */
const storeIn = Effect.fnUntraced(function* (openCache: OpenCache, key: string, response: Response) {
  const cache = yield* openCache;

  yield* io(() => {
    return cache.put(key, response);
  });
});

/**
 * Logs that the cache could not be used for an operation. The log names the operation only: the request's address and
 * the failure's cause may hold a query a person typed.
 */
const warnUnreachable = (operation: 'lookup' | 'store') => {
  return Effect.logWarning('provider_cache_unreachable').pipe(
    Effect.annotateLogs({
      operation,
    }),
  );
};

/**
 * The provider response cache on a cache storage: the Workers Cache API, where an entry lives as long as the
 * `Cache-Control: max-age` of the response it holds. Any failure of the storage (a runtime without one, a cache that
 * refuses an entry) is logged as a warning and leaves the lookup empty and the store undone, so a request still reaches
 * its provider. The Cache API stores only on a Worker served from a custom domain or route: on `*.workers.dev` and in
 * dashboard and Playground previews its operations have no effect, so every lookup is empty without a warning, and
 * behind Cloudflare Access it is not available.
 */
export const workersResponseCache = (storage: CacheStorageLike): ResponseCachePort => {
  const openCache = io(() => {
    return storage.open(CACHE_NAME);
  });

  return ResponseCache.of({
    lookup: (key) => {
      return lookupIn(openCache, key).pipe(
        Effect.catch(() => {
          return warnUnreachable('lookup').pipe(Effect.as(Option.none()));
        }),
      );
    },
    store: (key, response) => {
      return storeIn(openCache, key, response).pipe(
        Effect.catch(() => {
          return warnUnreachable('store');
        }),
      );
    },
  });
};

/**
 * The cache of a runtime without a Cache API (the Node.js that runs the tests): it keeps nothing, so every request
 * reaches its provider, and it logs nothing, since nothing there is amiss.
 */
const EMPTY_CACHE: ResponseCachePort = ResponseCache.of({
  lookup: Function.constant(Effect.succeedNone),
  store: Function.constant(Effect.void),
});

/**
 * The provider response cache on the Workers Cache API of the running Worker, or an empty cache where the runtime has
 * no Cache API.
 */
export const WorkersResponseCache = {
  layer: Layer.sync(ResponseCache, () => {
    if (Predicate.isUndefined(globalThis.caches)) {
      return EMPTY_CACHE;
    }

    return workersResponseCache(globalThis.caches);
  }),
};
