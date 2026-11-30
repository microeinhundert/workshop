import { assert, describe, it } from '@effect/vitest';
import { Effect, MutableHashMap, Option } from 'effect';

import { type CacheLike, workersResponseCache } from '#src/shared/api/workers-response-cache.ts';

/**
 * A cache storage whose one cache keeps its entries by key.
 */
const storageOf = (entries: MutableHashMap.MutableHashMap<string, Response>) => {
  const cache: CacheLike = {
    match: (key) => {
      return Promise.resolve(Option.getOrUndefined(MutableHashMap.get(entries, key)));
    },
    put: (key, response) => {
      MutableHashMap.set(entries, key, response);

      return Promise.resolve();
    },
  };

  return {
    open: () => {
      return Promise.resolve(cache);
    },
  };
};

/**
 * A response cache on a storage that holds nothing yet.
 */
const emptyCache = () => {
  const entries = MutableHashMap.empty<string, Response>();

  const storage = storageOf(entries);

  return workersResponseCache(storage);
};

/**
 * A cache storage that cannot be opened.
 */
const BROKEN_STORAGE = {
  open: () => {
    return Promise.reject(new TypeError('no cache storage'));
  },
};

describe('Workers response cache', () => {
  it.effect('answers a lookup with the response it kept', () => {
    return Effect.gen(function* () {
      const cache = emptyCache();
      yield* cache.store('key', new Response('body'));

      const kept = yield* cache.lookup('key');

      assert.deepStrictEqual(
        Option.map(kept, (response) => {
          return response.status;
        }),
        Option.some(200),
      );
    });
  });

  it.effect('answers a lookup of a key it does not hold with none', () => {
    return Effect.gen(function* () {
      const cache = emptyCache();

      const kept = yield* cache.lookup('key');

      assert.isTrue(Option.isNone(kept));
    });
  });

  it.effect('answers as an empty cache, and fails no store, when the storage cannot be opened', () => {
    return Effect.gen(function* () {
      const cache = workersResponseCache(BROKEN_STORAGE);
      yield* cache.store('key', new Response('body'));

      const kept = yield* cache.lookup('key');

      assert.isTrue(Option.isNone(kept));
    });
  });
});
