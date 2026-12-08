import { NodeServices } from '@effect/platform-node';
import { assert, describe, it, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Path } from 'effect';

import { callableInputs, calledInputs, dispatchInputs } from '#src/shared/model/workflow-inputs.ts';

/**
 * release-kit's reusable workflow, below the repository's root.
 */
const REUSABLE_WORKFLOW = '.github/workflows/release-kit.yml';

/**
 * The thin workflow the first-release guide shows.
 */
const THIN_WORKFLOW = 'examples/getting-started/release.yml';

/**
 * The text of a file below the repository's root.
 */
const repositoryFile = Effect.fn('repositoryFile')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return yield* fileSystem.readFileString(path.join(root, file));
});

/**
 * A workflow that is called, dispatched and calls another, as a repository writes one.
 */
const WORKFLOW = unindent`
  on:
    workflow_call:
      inputs:
        config:
          type: string
        dry-run:
          type: boolean
      secrets:
        NPM_TOKEN:
          required: false
    workflow_dispatch:
      inputs:
        lane:
          type: string
  jobs:
    release:
      uses: ./.github/workflows/other.yml
      with:
        config: release.config.ts
        lane: \${{ inputs.lane }}
      secrets: inherit
`;

describe('workflow inputs', () => {
  describe('of a workflow', () => {
    it('reads the inputs it is called with, those of a manual run, and those it passes to the workflow it calls', () => {
      assert.deepStrictEqual(callableInputs(WORKFLOW), ['config', 'dry-run']);
      assert.deepStrictEqual(dispatchInputs(WORKFLOW), ['lane']);
      assert.deepStrictEqual(calledInputs(WORKFLOW), ['config', 'lane']);
    });
  });

  layer(NodeServices.layer)("of the first-release guide's thin workflow", (withFiles) => {
    withFiles.effect("passes only inputs the reusable workflow takes, its configuration and every manual run's input among them", () => {
      return Effect.gen(function* () {
        const reusable = yield* repositoryFile(REUSABLE_WORKFLOW);
        const fileSystem = yield* FileSystem.FileSystem;
        const thin = yield* fileSystem.readFileString(THIN_WORKFLOW);

        const passed = calledInputs(thin);

        assert.deepStrictEqual(Array.difference(passed, callableInputs(reusable)), []);
        assert.include(passed, 'config');
        assert.deepStrictEqual(Array.difference(Array.difference(callableInputs(reusable), ['config', 'setup']), dispatchInputs(thin)), []);
        assert.deepStrictEqual(Array.difference(dispatchInputs(thin), passed), []);
      });
    });
  });
});
