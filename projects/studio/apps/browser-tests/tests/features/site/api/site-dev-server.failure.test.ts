import { assert, describe, it } from '@effect/vitest';
import { Effect, Ref } from 'effect';

import { startFailed } from '#src/features/site/api/site-dev-server.ts';

describe("The Site's dev server failing to start", () => {
  it.effect('carries the output of the dev server in its message, which is all a test report prints', () => {
    return Effect.gen(function* () {
      const output = yield* Ref.make<readonly string[]>(['vite: optimizing dependencies', 'D1_ERROR: no such table: users']);

      const failure = yield* Effect.flip(startFailed(output, 'it exited'));

      assert.include(failure.message, "The Site's dev server did not start: it exited.");
      assert.include(failure.message, 'D1_ERROR: no such table: users');
    });
  });

  it.effect('names the reason alone when the dev server printed nothing', () => {
    return Effect.gen(function* () {
      const output = yield* Ref.make<readonly string[]>([]);

      const failure = yield* Effect.flip(startFailed(output, 'it exited'));

      assert.strictEqual(failure.message, "The Site's dev server did not start: it exited.");
    });
  });
});
