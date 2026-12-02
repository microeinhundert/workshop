import { Effect, Option, Record, Ref } from 'effect';

import type { ResponseCachePort } from '#src/shared/api/response-cache.ts';

/**
 * What a test reads of a memory cache: the port a client caches through, and the keys it holds.
 */
export interface MemoryResponseCache {
  readonly cache: ResponseCachePort;
  readonly entries: Ref.Ref<{
    readonly [key: string]: Response;
  }>;
}

/**
 * A response cache that keeps what it is given in memory, for as long as the test runs, and answers each lookup with a
 * copy of the entry so its body can be read again.
 */
export const memoryResponseCache = Effect.fnUntraced(function* () {
  const entries = yield* Ref.make<{
    readonly [key: string]: Response;
  }>({});

  const cache: ResponseCachePort = {
    lookup: (key) => {
      return Ref.get(entries).pipe(
        Effect.map((held) => {
          return Option.map(Record.get(held, key), (response) => {
            return response.clone();
          });
        }),
      );
    },
    store: (key, response) => {
      return Ref.update(entries, Record.set(key, response));
    },
  };

  return {
    cache,
    entries,
  };
});
