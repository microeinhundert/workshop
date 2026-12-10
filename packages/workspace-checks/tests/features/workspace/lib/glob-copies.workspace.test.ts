import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { repositoryAt } from '@microeinhundert/workspaces';
import { Effect } from 'effect';

import { repositoryGlobCopyMismatches } from '#src/features/workspace/lib/glob-copies.ts';

layer(NodeServices.layer)('the workspace', (it) => {
  it.effect("repeats the root manifest's workspace globs in the install action's cache paths and the root format scripts' negations, and nowhere differently", () => {
    return Effect.gen(function* () {
      const repository = yield* repositoryAt(import.meta.dirname);
      const mismatches = yield* repositoryGlobCopyMismatches(repository);

      assert.deepStrictEqual(mismatches, []);
    });
  });
});
