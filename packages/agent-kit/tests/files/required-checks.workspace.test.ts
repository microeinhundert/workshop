import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import requiredChecksFile from '#data/required-checks.json' with { type: 'json' };
import { decodePullRequestWorkflow, pullRequestCheckNames } from '#src/features/merge-gate/model/pull-request-workflow.ts';
import { decodeRequiredChecks } from '#src/features/merge-gate/model/required-checks.ts';

/**
 * The repository's workflows folder, relative to its root.
 */
const WORKFLOWS_FOLDER = '.github/workflows';

layer(NodeServices.layer)('The merge gate', (it) => {
  it.effect('requires only checks that a workflow reports on a pull request, since a check no pull request run reports is never there to wait for', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* workspaceRoot(import.meta.dirname);
      const folder = path.join(root, WORKFLOWS_FOLDER);
      const names = yield* fileSystem.readDirectory(folder);
      const files = pipe(names, Array.filter(String.endsWith('.yml')));

      const reported = yield* Effect.forEach(
        files,
        Effect.fnUntraced(function* (file) {
          const text = yield* fileSystem.readFileString(path.join(folder, file));
          const workflow = yield* decodePullRequestWorkflow(text);

          return pullRequestCheckNames(workflow);
        }),
        {
          concurrency: 'unbounded',
        },
      );

      const required = yield* decodeRequiredChecks(requiredChecksFile);

      assert.isNotEmpty(required.names);
      assert.deepStrictEqual(Array.difference(required.names, Array.flatten(reported)), []);
    });
  });
});
