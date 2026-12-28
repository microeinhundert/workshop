import { Array, Option, Result, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { haveReleased } from '#src/features/observe/model/deployments.ts';
import type { ObservedState } from '#src/features/observe/model/observed-state.ts';
import type { FilesInLane } from '#src/features/plan/model/files-version.ts';
import { releasesFiles, requireObservedLane } from '#src/features/plan/model/release-lanes.ts';

/**
 * The versions of a workspace with files: those observed of them, and those a Deployment of files names.
 */
const versionsWithFiles = ({ deployments, versions }: Pick<FilesInLane['target'], 'deployments' | 'versions'>) => {
  return Array.map([...versions, ...Array.map(deployments, Struct.get('payload'))], Struct.get('version'));
};

/**
 * The versions of a workspace npm released without files, as those of the time its `files` target was removed: a
 * version whose files arrive late does not take the latest badge from a newer one of them. Where the configuration has
 * the target, only npm's succeeded Deployment tells such a version from one whose files are still to come.
 */
const publishedWithoutFiles = (config: ReleaseConfig, { targets }: ObservedState, target: Pick<FilesInLane['target'], 'deployments' | 'versions' | 'workspace'>) => {
  const published = Array.flatMap(targets, (observed) => {
    if (observed.workspace !== target.workspace) {
      return [];
    }

    if (!releasesFiles(config, target.workspace)) {
      return observed.published;
    }

    return Array.filter(observed.published, (version) => {
      return haveReleased(observed.deployments, version);
    });
  });

  return Array.difference(published, versionsWithFiles(target));
};

/**
 * A `files` target as the plan of one of its versions in a lane sees it: with the versions npm released into that lane
 * without files ({@link publishedWithoutFiles}).
 */
export const targetInLane = (config: ReleaseConfig, state: ObservedState, target: Pick<FilesInLane['target'], 'deployments' | 'versions' | 'workspace'>) => {
  return (lane: string): FilesInLane['target'] => {
    return {
      ...target,
      releasedWithoutFiles: Array.filter(publishedWithoutFiles(config, state, target), (version) => {
        const found = requireObservedLane(config, {
          version,
          workspace: target.workspace,
        });

        return Option.exists(Result.getSuccess(found), (staging) => {
          return staging.lane === lane;
        });
      }),
    };
  };
};
