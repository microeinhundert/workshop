// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { Effect, MutableRef } from 'effect';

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

describe('hydration chunk', () => {
  it.effect('fails with a typed failure carrying the rejection when the chunk cannot be loaded', () => {
    return Effect.gen(function* () {
      sessionStorage.clear();

      const error = yield* Effect.flip(loadHydrationChunk(retired, sessionStorage, countedReload().reload));
      assert.instanceOf(error, HydrationChunkUnavailable);
      assert.instanceOf(error.cause, TypeError);
    });
  });

  it.effect('reloads the page once for a chunk that keeps failing, never in a loop', () => {
    return Effect.gen(function* () {
      sessionStorage.clear();
      const { reload, reloads } = countedReload();

      yield* Effect.flip(loadHydrationChunk(retired, sessionStorage, reload));
      yield* Effect.flip(loadHydrationChunk(retired, sessionStorage, reload));

      assert.strictEqual(MutableRef.get(reloads), 1);
    });
  });

  it.effect('reloads again after a chunk loaded, so a later deploy can recover the page', () => {
    return Effect.gen(function* () {
      sessionStorage.clear();
      const { reload, reloads } = countedReload();

      yield* Effect.flip(loadHydrationChunk(retired, sessionStorage, reload));
      const module = yield* loadHydrationChunk(loaded, sessionStorage, reload);
      yield* Effect.flip(loadHydrationChunk(retired, sessionStorage, reload));

      assert.property(module, 'hydrateStudio');
      assert.strictEqual(MutableRef.get(reloads), 2);
    });
  });

  it.effect('keeps the page as it is when its storage cannot record the reload', () => {
    return Effect.gen(function* () {
      const { reload, reloads } = countedReload();

      const error = yield* Effect.flip(loadHydrationChunk(retired, blockedStorage, reload));
      yield* loadHydrationChunk(loaded, blockedStorage, reload);

      assert.instanceOf(error, HydrationChunkUnavailable);
      assert.strictEqual(MutableRef.get(reloads), 0);
    });
  });
});
