import { Array, Effect, Option, pipe, Result } from 'effect';

import { type FilesHistory, observeNamedRelease, siblingAmong, unreleasedDeployments, wellFormedDeployments } from '#src/features/observe/lib/observe-files.ts';
import { READ_CONCURRENCY } from '#src/features/observe/lib/observed-facts.ts';
import { isFilesDeployment, isHeldByNpm } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState, RemovedFiles } from '#src/features/observe/model/observed-state.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';

/**
 * What a state says of removed `files` targets where nothing is left of any.
 */
const NOTHING_LEFT: Pick<ObservedState, 'removedFiles'> = {};

/**
 * The workspaces of the configuration's `files` targets.
 */
const declaredWorkspaces = (targets: readonly TargetWorkspace[]) => {
  return Array.filterMap(targets, ({ target, workspace }) => {
    if (target.kind !== 'files') {
      return Result.failVoid;
    }

    return Result.succeed(workspace.name);
  });
};

/**
 * The workspaces with files the given Deployments name and none says are released,
 * though no target of the configuration releases files of them any more.
 */
const removedWorkspaces = (targets: readonly TargetWorkspace[], deployments: readonly Deployment[]) => {
  const recorded = Array.filterMap(deployments, (deployment) => {
    if (!isFilesDeployment(deployment)) {
      return Result.failVoid;
    }

    return Result.succeed(deployment.payload.target);
  });

  return pipe(recorded, Array.dedupe, Array.difference(declaredWorkspaces(targets)));
};

/**
 * The release facts of the version of files a Deployment names, with the files and under the tag it names.
 */
const observeRecorded = (history: FilesHistory) => {
  return (deployment: Deployment) => {
    return observeNamedRelease(history, {
      deployment: Option.some(deployment),
      files: deployment.payload.files ?? [],
      name: deployment.ref,
      version: deployment.payload.version,
    });
  };
};

/**
 * What the Deployments of a workspace in the Project's lanes still record of its files, whose target is removed: the
 * release facts of each version none says is released ({@link observeRecorded}). A rejection counts on any Deployment
 * of the workspace, since the npm target may be gone as well.
 */
const observeRemoved = Effect.fnUntraced(function* (history: FilesHistory) {
  const { deployments, sibling, workspace } = history;
  const ofFiles = Array.filter(deployments, isFilesDeployment);
  const unreleased = unreleasedDeployments(ofFiles);

  yield* wellFormedDeployments(workspace, ofFiles);

  const versions = yield* Effect.forEach(unreleased, observeRecorded(history), {
    concurrency: READ_CONCURRENCY,
  });

  const isHeld = isHeldByNpm(deployments, workspace);

  const removed: RemovedFiles = {
    deployments: ofFiles,
    heldByNpm: Array.filterMap(versions, ({ version }) => {
      if (Option.isSome(sibling) || !isHeld(version)) {
        return Result.failVoid;
      }

      return Result.succeed(version);
    }),
    versions,
    workspace,
  };

  return removed;
});

/**
 * What is left of the `files` targets the configuration no longer has ({@link observeRemoved}), so that a version
 * drafted for files is not released as if it had none. Nothing where every version of theirs is released.
 */
export const observeRemovedFiles = Effect.fn('observeRemovedFiles')(function* (targets: readonly TargetWorkspace[], deployments: readonly Deployment[], npmTargets: readonly ObservedNpmTarget[]) {
  const observed = yield* Effect.forEach(
    removedWorkspaces(targets, deployments),
    (workspace) => {
      return observeRemoved({
        deployments: Array.filter(deployments, ({ payload }) => {
          return payload.target === workspace;
        }),
        sibling: siblingAmong(npmTargets, workspace),
        workspace,
      });
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  const removedFiles = Array.filter(observed, ({ versions }) => {
    return Array.isReadonlyArrayNonEmpty(versions);
  });

  if (Array.isReadonlyArrayEmpty(removedFiles)) {
    return NOTHING_LEFT;
  }

  return {
    removedFiles,
  };
});
