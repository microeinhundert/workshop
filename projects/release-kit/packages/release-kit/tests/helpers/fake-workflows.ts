import { Array, Effect, Record, Result, Struct } from 'effect';

import type { GitHubPort } from '#src/shared/api/github.ts';
import { GitHubNotAsExpected, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { WorkflowDispatch } from '#src/shared/model/github-records.ts';
import { type FakeWorld, leaves, readWorld, type World, writeWorld } from '#tests/helpers/fake-world.ts';

/**
 * Records a manual run started in the world.
 */
const dispatchWorkflow = (dispatch: WorkflowDispatch) => {
  return (state: World) => {
    return Result.succeed(
      leaves(
        Struct.assign(state, {
          dispatches: Array.append(state.dispatches, dispatch),
        }),
      ),
    );
  };
};

/**
 * The workflow file a world's run ran; a run the world lacks fails as GitHub does.
 */
const runWorkflow = (world: FakeWorld, run: string) => {
  return Effect.flatMap(readWorld(world, Struct.get('runs')), (runs) => {
    return Effect.fromOption(Record.get(runs, run), () => {
      return GitHubRequestFailed.make({
        fix: 'Name a run of the repository.',
        message: `The repository has no workflow run ${run}.`,
        reason: GitHubNotAsExpected.make({}),
      });
    });
  });
};

/**
 * GitHub's workflows over the world: the file each run ran, and the manual runs started.
 */
export const fakeWorkflows = (world: FakeWorld): Pick<GitHubPort, 'dispatchWorkflow' | 'runWorkflow'> => {
  return {
    dispatchWorkflow: (dispatch) => {
      return writeWorld(world, dispatchWorkflow(dispatch));
    },
    runWorkflow: (run) => {
      return runWorkflow(world, run);
    },
  };
};
