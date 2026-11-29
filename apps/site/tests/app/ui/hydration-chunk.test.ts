// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect, Function, MutableRef } from 'effect';

import { HydrationChunkUnavailable } from '#src/app/ui/hydration-chunk-unavailable.ts';
import { loadHydrationChunk } from '#src/app/ui/hydration-chunk.ts';
import { countedReload } from '#tests/helpers/counted-reload.ts';

/**
 * A chunk that loads.
 */
const loaded = () => {
  return Promise.resolve({
    hydrateStudio: Effect.void,
  });
};

/**
 * A chunk whose import rejects, as a retired hashed chunk or a dropped connection does.
 */
const retired = () => {
  return Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
};

/**
 * Storage that throws on every access, as a browser that blocks site data does.
 */
const blockedStorage: Storage = {
  clear: () => {
    throw new DOMException('blocked', 'SecurityError');
  },
  getItem: () => {
    throw new DOMException('blocked', 'SecurityError');
  },
  key: () => {
    throw new DOMException('blocked', 'SecurityError');
  },
  length: 0,
  removeItem: () => {
    throw new DOMException('blocked', 'SecurityError');
  },
  setItem: () => {
    throw new DOMException('blocked', 'SecurityError');
  },
};

/**
 * The session storage as the entry reads it.
 */
const session = () => {
  return sessionStorage;
};

/**
 * The storage of a browser that blocks site data, where accesses throw.
 */
const blocked = Function.constant(blockedStorage);

/**
 * A `sessionStorage` getter that throws, as it does in a browser that blocks site data.
 */
const refusedStorage = (): Storage => {
  throw new DOMException('blocked', 'SecurityError');
};

describe('hydration chunk', () => {
  it.effect('fails with a typed failure carrying the rejection when the chunk cannot be loaded', () => {
    return Effect.gen(function* () {
      sessionStorage.clear();

      const error = yield* Effect.flip(loadHydrationChunk(retired, session, countedReload().reload));
      assert.instanceOf(error, HydrationChunkUnavailable);
      assert.instanceOf(error.cause, TypeError);
    });
  });

  it.effect('reloads the page once for a chunk that keeps failing, never in a loop', () => {
    return Effect.gen(function* () {
      sessionStorage.clear();
      const { reload, reloads } = countedReload();

      yield* Effect.flip(loadHydrationChunk(retired, session, reload));
      yield* Effect.flip(loadHydrationChunk(retired, session, reload));

      assert.strictEqual(MutableRef.get(reloads), 1);
    });
  });

  it.effect('reloads again after a chunk loaded, so a later deploy can recover the page', () => {
    return Effect.gen(function* () {
      sessionStorage.clear();
      const { reload, reloads } = countedReload();

      yield* Effect.flip(loadHydrationChunk(retired, session, reload));
      const module = yield* loadHydrationChunk(loaded, session, reload);
      yield* Effect.flip(loadHydrationChunk(retired, session, reload));

      assert.property(module, 'hydrateStudio');
      assert.strictEqual(MutableRef.get(reloads), 2);
    });
  });

  it.effect('keeps the page as it is when its storage cannot record the reload', () => {
    return Effect.gen(function* () {
      const { reload, reloads } = countedReload();

      const error = yield* Effect.flip(loadHydrationChunk(retired, blocked, reload));
      yield* loadHydrationChunk(loaded, blocked, reload);

      assert.instanceOf(error, HydrationChunkUnavailable);
      assert.strictEqual(MutableRef.get(reloads), 0);
    });
  });

  it.effect('loads the chunk and keeps the page as it is when the session storage itself cannot be reached', () => {
    return Effect.gen(function* () {
      const { reload, reloads } = countedReload();

      const module = yield* loadHydrationChunk(loaded, refusedStorage, reload);
      const error = yield* Effect.flip(loadHydrationChunk(retired, refusedStorage, reload));

      assert.property(module, 'hydrateStudio');
      assert.instanceOf(error, HydrationChunkUnavailable);
      assert.strictEqual(MutableRef.get(reloads), 0);
    });
  });
});
