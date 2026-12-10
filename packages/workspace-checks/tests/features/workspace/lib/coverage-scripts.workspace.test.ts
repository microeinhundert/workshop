import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect, Record, String } from 'effect';

import { flagEndedCoverageScripts, workspaceCoverageScripts } from '#src/features/workspace/lib/coverage-scripts.ts';

layer(NodeServices.layer)('the workspace', (it) => {
  it.effect("runs every package's coverage as `HOUSE_COVERAGE=true vp test`, so arguments after `npm run test:coverage --` read as after `vp test`", () => {
    return Effect.gen(function* () {
      const repository = yield* repositoryAt(import.meta.dirname);
      const scripts = workspaceCoverageScripts(repository.workspaces);

      assert.isTrue(Array.some(Record.keys(scripts), String.startsWith('projects/')));
      assert.include(Record.keys(scripts), 'packages/effect-kit');
      assert.deepStrictEqual(flagEndedCoverageScripts(scripts), {});
    });
  });
});
