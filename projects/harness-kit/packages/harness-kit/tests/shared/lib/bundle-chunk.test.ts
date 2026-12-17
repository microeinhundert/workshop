import { assert, describe, it } from '@effect/vitest';
import { Cause, Effect, Exit } from 'effect';

import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

describe('loadChunk', () => {
  it.effect('loads the module the import names', () => {
    return Effect.gen(function* () {
      const { loadChunk: loaded } = yield* loadChunk(() => {
        return import('#src/shared/lib/bundle-chunk.ts');
      });

      assert.strictEqual(loaded, loadChunk);
    });
  });

  it.effect('dies with the rejection of a chunk that cannot load', () => {
    return Effect.gen(function* () {
      const missing = new Error('Cannot find module ./command-line-x.mjs');

      const exit = yield* Effect.exit(
        loadChunk(() => {
          return Promise.reject(missing);
        }),
      );

      assert.deepStrictEqual(exit, Exit.failCause(Cause.die(missing)));
    });
  });

  it.effect('dies with the error a loader throws before it returns a promise', () => {
    return Effect.gen(function* () {
      const thrown = new Error('Loader threw');

      const exit = yield* Effect.exit(
        loadChunk(() => {
          throw thrown;
        }),
      );

      assert.deepStrictEqual(exit, Exit.failCause(Cause.die(thrown)));
    });
  });
});
