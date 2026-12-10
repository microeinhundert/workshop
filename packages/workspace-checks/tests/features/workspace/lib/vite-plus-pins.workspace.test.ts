import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect } from 'effect';

import { CheckIdSchema } from '#src/features/check/model/check.ts';
import { runConfig } from '#src/features/testing/lib/check-runs.ts';

layer(NodeServices.layer)('the workspace', (it) => {
  it.effect('keeps the `vite` alias, the `vitest` override and `@vitest/coverage-v8` on the versions the installed vite-plus pins', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);

      const run = yield* runConfig(root, {
        checks: ['vite-plus-pins'],
      });

      assert.deepStrictEqual(run.ran, [CheckIdSchema.make('vite-plus-pins')]);
      assert.deepStrictEqual(run.newViolations, []);
      assert.deepStrictEqual(run.staleEntries, []);
    });
  });
});
