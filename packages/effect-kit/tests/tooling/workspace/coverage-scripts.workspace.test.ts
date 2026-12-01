import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path, Record } from 'effect';

import { flagEndedCoverageScripts, workspaceCoverageScripts } from '#tooling/workspace/coverage-scripts.ts';

/**
 * The repository root, five folders above this file's folder.
 */
const REPOSITORY_ROOT = ['..', '..', '..', '..', '..'];

layer(NodeServices.layer)('the workspace', (it) => {
  it.effect("runs every package's coverage as `STUDIO_COVERAGE=true vp test`, so arguments after `npm run test:coverage --` read as after `vp test`", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const scripts = yield* workspaceCoverageScripts(path.join(import.meta.dirname, ...REPOSITORY_ROOT));

      assert.include(Record.keys(scripts), 'apps/site');
      assert.include(Record.keys(scripts), 'packages/effect-kit');
      assert.deepStrictEqual(flagEndedCoverageScripts(scripts), {});
    });
  });
});
