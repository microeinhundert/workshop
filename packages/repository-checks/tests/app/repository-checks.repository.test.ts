import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runConfig } from '@microeinhundert/workspace-checks/testing';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect } from 'effect';

import { REPOSITORY_CHECKS } from '#src/app/repository-checks.ts';

/**
 * The ids of the Checks this package builds, which the root configuration places.
 */
const IDS = Array.map(REPOSITORY_CHECKS, (check) => {
  return check.id;
});

layer(NodeServices.layer)("The repository's own Checks", (it) => {
  it.effect('run from the root configuration and find nothing its baseline does not record', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);

      const report = yield* runConfig(root, {
        checks: IDS,
      });

      assert.deepStrictEqual(report.ran, IDS);
      assert.deepStrictEqual(report.newViolations, []);
      assert.deepStrictEqual(report.staleEntries, []);
    });
  });
});
