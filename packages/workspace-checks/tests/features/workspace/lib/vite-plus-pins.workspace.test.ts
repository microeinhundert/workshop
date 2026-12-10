import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect } from 'effect';

import { describeMismatch, repositoryVitePlusMismatches } from '#src/features/workspace/lib/vite-plus-pins.ts';

layer(NodeServices.layer)('the workspace', (it) => {
  it.effect('keeps the `vite` alias, the `vitest` override and `@vitest/coverage-v8` on the versions the installed vite-plus pins', () => {
    return Effect.gen(function* () {
      const repository = yield* repositoryAt(import.meta.dirname);
      const mismatches = yield* repositoryVitePlusMismatches(repository);

      assert.deepStrictEqual(Array.map(mismatches, describeMismatch), []);
    });
  });
});
