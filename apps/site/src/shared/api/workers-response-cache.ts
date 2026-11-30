import { Effect, Layer, Option } from 'effect';

import { ResponseCache, type ResponseCachePort } from '#src/shared/api/response-cache.ts';
import { io } from '#src/shared/lib/studio-io.ts';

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
 * The provider response cache on a cache storage: the Workers Cache API, where an entry lives as long as the
 * `Cache-Control: max-age` of the response it holds. Any failure of the storage (a runtime without one, a cache that
 * refuses an entry) leaves the lookup empty and the store undone, so a request still reaches its provider.
 */
export const workersResponseCache = (storage: CacheStorageLike): ResponseCachePort => {
  const openCache = io(() => {
    return storage.open(CACHE_NAME);
  });

  return ResponseCache.of({
    lookup: Effect.fnUntraced(
      function* (key) {
        const cache = yield* openCache;

        const kept = yield* io(() => {
          return cache.match(key);
        });

        return Option.fromUndefinedOr(kept);
      },
      (attempt) => {
        return Effect.orElseSucceed(attempt, Option.none);
      },
    ),
    store: Effect.fnUntraced(
      function* (key, response) {
        const cache = yield* openCache;

        yield* io(() => {
          return cache.put(key, response);
        });
      },
      (attempt) => {
        return Effect.ignore(attempt);
      },
    ),
  });
};

/**
 * The provider response cache on the Workers Cache API of the running Worker.
 */
export const WorkersResponseCache = {
  layer: Layer.succeed(ResponseCache, workersResponseCache(globalThis.caches)),
};
